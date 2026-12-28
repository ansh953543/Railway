import {
  AnnouncementEvent,
  PassengerRecord,
  RadioMessage,
  SignalAspect,
  SignalState,
  SimulationSnapshot,
  StationCrowdState,
  TrainEntity,
  WeatherMode,
} from '../types/railway';
import {
  CORRIDOR_LENGTH,
  createInitialSignals,
  createInitialTrains,
  createInitialTteRecords,
  getSpeedLimitAt,
  getStationById,
  LOCO_SPECS,
  STATIONS,
} from './worldNetwork';

const MAX_RADIO_LOG = 60;
const MAX_ANNOUNCEMENTS = 20;

export class RailwaySimulation {
  public simTimeMinutes = 510; // 08:30 morning golden light
  public timeScale = 1;
  public paused = false;
  public weather: WeatherMode = 'clear';
  public globalHold = false;

  public stations: StationCrowdState[] = [];
  public signals: SignalState[] = [];
  public trains: TrainEntity[] = [];
  public radioLog: RadioMessage[] = [];
  public announcements: AnnouncementEvent[] = [];
  public conflictWarnings: string[] = [];
  public tteRecords: PassengerRecord[] = [];
  public tteRevenueInr = 0;
  public tteInspectedCount = 0;

  public activeTrainId = 't-12951';
  public activeStationId = 'ndls';

  private idCounter = 1;
  private onAnnouncementCb?: (event: AnnouncementEvent) => void;
  private onHornCb?: (train: TrainEntity) => void;

  constructor(callbacks?: {
    onAnnouncement?: (event: AnnouncementEvent) => void;
    onHorn?: (train: TrainEntity) => void;
  }) {
    this.onAnnouncementCb = callbacks?.onAnnouncement;
    this.onHornCb = callbacks?.onHorn;
    this.reset();
  }

  public reset() {
    this.simTimeMinutes = 510;
    this.timeScale = 1;
    this.paused = false;
    this.weather = 'clear';
    this.globalHold = false;
    this.signals = createInitialSignals();
    this.trains = createInitialTrains();
    this.tteRecords = createInitialTteRecords();
    this.tteRevenueInr = 0;
    this.tteInspectedCount = 0;
    this.announcements = [];
    this.conflictWarnings = [];
    this.stations = STATIONS.map((s, idx) => ({
      stationId: s.id,
      waitingPassengers: s.isMajor ? 140 + idx * 25 : 48,
      boardingNow: 0,
      alightingNow: 0,
      lastAnnouncement: `Welcome to ${s.name}. Please keep clear of the yellow platform line.`,
      lastAnnouncementTime: Date.now(),
    }));
    this.radioLog = [
      {
        id: 'r-init-1',
        senderName: 'NDLS Control',
        senderRole: 'station_master',
        channel: 'CORRIDOR',
        text: '12951 Mumbai Rajdhani cleared for departure once Guard confirms All-Right signal.',
        timestampSimMin: 509,
        timestampReal: Date.now() - 12000,
      },
      {
        id: 'r-init-2',
        senderName: '22436 Loco',
        senderRole: 'loco_pilot',
        channel: 'CORRIDOR',
        text: 'Vande Bharat approaching Ghaziabad Halt on UP Main. Line clear.',
        timestampSimMin: 510,
        timestampReal: Date.now() - 4000,
      },
    ];
    this.activeTrainId = 't-12951';
    this.activeStationId = 'ndls';
    this.updateSignalsAndConflicts();
  }

  public setPlayerDrivenTrain(trainId: string) {
    this.activeTrainId = trainId;
    for (const t of this.trains) {
      t.isPlayerControlled = t.id === trainId;
    }
  }

  public setRoleMode(isLocoPilot: boolean) {
    for (const t of this.trains) {
      t.isPlayerControlled = isLocoPilot && t.id === this.activeTrainId;
    }
  }

  public step(rawDt: number) {
    if (this.paused) return;
    const clampedDt = Math.min(rawDt, 0.08);
    // Advance simulation clock (1 real sec = 1 sim sec at 1x -> 1/60 min)
    this.simTimeMinutes = (this.simTimeMinutes + (clampedDt * this.timeScale) / 60) % 1440;

    // Physics step scales gently so trains remain readable at higher sim speeds
    const simDt = clampedDt * Math.min(this.timeScale, 8);

    // 1. Update block signalling & detect platform/track conflicts
    this.updateSignalsAndConflicts();

    // 2. Update every train (AI + Player)
    for (const train of this.trains) {
      this.updateTrain(train, simDt);
    }

    // 3. Ambient station passenger drift
    for (const st of this.stations) {
      const target = STATIONS.find((s) => s.id === st.stationId)?.isMajor ? 150 : 52;
      if (st.waitingPassengers < target) {
        st.waitingPassengers = Math.min(target + 40, st.waitingPassengers + clampedDt * 0.4);
      }
      st.boardingNow = Math.max(0, st.boardingNow - clampedDt * 2.5);
      st.alightingNow = Math.max(0, st.alightingNow - clampedDt * 2.5);
    }
  }

  private updateSignalsAndConflicts() {
    this.conflictWarnings = [];

    // Check platform double-booking & wrong-direction conflicts per station
    for (const station of STATIONS) {
      const platformMap = new Map<number, TrainEntity[]>();
      for (const t of this.trains) {
        const stop = t.timetable.find((s) => s.stationId === station.id && !s.departed);
        if (stop) {
          const arr = platformMap.get(stop.platformNumber) ?? [];
          arr.push(t);
          platformMap.set(stop.platformNumber, arr);

          // Check opposite-direction assignment (e.g. UP train routed to DN track)
          const pfDef = station.platforms.find((p) => p.number === stop.platformNumber);
          if (pfDef) {
            const isUpTrack = pfDef.trackLine.startsWith('UP');
            if ((t.direction === 1 && !isUpTrack) || (t.direction === -1 && isUpTrack)) {
              this.conflictWarnings.push(
                `${station.code} PF-${stop.platformNumber} wrong line: ${t.number} (${t.direction === 1 ? 'UP' : 'DN'}) on ${pfDef.trackLine}`
              );
            }
          }
        }
      }
      platformMap.forEach((arr, pf) => {
        if (arr.length > 1) {
          this.conflictWarnings.push(
            `${station.code} PF-${pf} double-booked: ${arr.map((t) => t.number).join(' & ')}`
          );
        }
      });
    }

    // Compute simplified educational 4-aspect automatic block signals
    const computeLineSignals = (line: 'UP_MAIN' | 'DN_MAIN') => {
      const lineSignals = this.signals
        .filter((s) => s.trackLine === line)
        .sort((a, b) => (line === 'UP_MAIN' ? a.z - b.z : b.z - a.z));

      for (const sig of lineSignals) {
        const zMin = Math.min(sig.z, sig.blockEndZ);
        const zMax = Math.max(sig.z, sig.blockEndZ);
        const occupant = this.trains.find((t) => {
          if (t.trackLine !== line) return false;
          const tailZ = t.z - t.direction * t.lengthM;
          const tMin = Math.min(t.z, tailZ);
          const tMax = Math.max(t.z, tailZ);
          return tMax >= zMin && tMin <= zMax;
        });
        sig.occupiedByTrainId = occupant ? occupant.id : null;
      }

      // Cascade aspects backwards (Green -> Double Yellow -> Yellow -> Red)
      for (let i = lineSignals.length - 1; i >= 0; i--) {
        const sig = lineSignals[i];
        if (sig.occupiedByTrainId) {
          sig.autoAspect = 'red';
        } else {
          const next1 = lineSignals[i + 1];
          const next2 = lineSignals[i + 2];
          if (next1 && next1.autoAspect === 'red') {
            sig.autoAspect = 'yellow';
          } else if (next2 && next2.autoAspect === 'red') {
            sig.autoAspect = 'double_yellow';
          } else {
            sig.autoAspect = 'green';
          }
        }

        if (this.globalHold) {
          sig.aspect = 'red';
        } else if (sig.manualOverride === 'hold_red') {
          sig.aspect = 'red';
        } else if (sig.manualOverride === 'force_green' && sig.autoAspect === 'green') {
          sig.aspect = 'green';
        } else {
          // A previously cleared signal must return to automatic protection if
          // occupancy or a downstream restriction makes the route unsafe.
          if (sig.manualOverride === 'force_green') sig.manualOverride = 'auto';
          sig.aspect = sig.autoAspect;
        }
      }
    };

    computeLineSignals('UP_MAIN');
    computeLineSignals('DN_MAIN');
  }

  private getNextSignalForTrain(train: TrainEntity): { signal: SignalState | null; distanceM: number } {
    const line = train.trackLine === 'DN_LOOP' ? 'DN_MAIN' : train.trackLine === 'UP_LOOP' ? 'UP_MAIN' : train.trackLine;
    let best: SignalState | null = null;
    let bestDist = Infinity;

    for (const sig of this.signals) {
      if (sig.trackLine !== line) continue;
      const dist = (sig.z - train.z) * train.direction;
      if (dist > -2 && dist < bestDist) {
        bestDist = dist;
        best = sig;
      }
    }
    return { signal: best, distanceM: best ? Math.max(0, bestDist) : 9999 };
  }

  private updateTrain(train: TrainEntity, dt: number) {
    const spec = LOCO_SPECS[train.locoModel];
    const adhesion =
      this.weather === 'storm' ? 0.68 : this.weather === 'rain' ? 0.8 : this.weather === 'fog' ? 0.92 : 1.0;
    const sanderBoost = train.sanderOn ? 0.16 : 0;
    const grip = Math.min(1, adhesion + sanderBoost);

    // Next signal lookup
    const { signal: nextSig, distanceM } = this.getNextSignalForTrain(train);
    train.nextSignalId = nextSig ? nextSig.id : null;
    train.nextSignalAspect = nextSig ? nextSig.aspect : 'green';
    train.nextSignalDistanceM = Math.round(distanceM);

    // Current line/zone speed limit
    let limitKmh = getSpeedLimitAt(train.z, train.trackLine, spec.maxSpeedKmh);
    if (train.nextSignalAspect === 'yellow' && distanceM < 320) {
      limitKmh = Math.min(limitKmh, 35);
    } else if (train.nextSignalAspect === 'double_yellow' && distanceM < 420) {
      limitKmh = Math.min(limitKmh, 70);
    }
    train.currentSpeedLimitKmh = limitKmh;

    // Identify nearest station platform containing locomotive center
    let atStationId: string | null = null;
    for (const st of STATIONS) {
      if (train.z >= st.zStart && train.z <= st.zEnd) {
        atStationId = st.id;
        break;
      }
    }
    train.currentStationId = atStationId;

    // Route trains smoothly between loop platforms and main line at station turnouts
    this.syncTrackRouting(train);

    // Run independent AI driver for non-player trains
    if (!train.isPlayerControlled) {
      this.runAiDriver(train, dt, limitKmh, nextSig, distanceM, grip);
    }

    // Power check (electric loco needs pantograph up)
    const hasTraction =
      spec.type === 'Diesel' ? true : train.pantographUp;
    const guardHold = Boolean(train.currentStationId && !train.guardReady);
    const effectiveThrottle =
      !train.emergencyBrake && !train.heldByControl && !this.globalHold && !guardHold && hasTraction && !train.doorsOpen
        ? train.throttleNotch / 8
        : 0;

    // Physics integration
    const accelForce = effectiveThrottle * spec.accelMps2 * grip;
    const brakeForce =
      train.emergencyBrake
        ? spec.brakeMps2 * 1.9
        : guardHold
          ? spec.brakeMps2 * 0.65
          : (train.brakePercent / 100) * spec.brakeMps2 * (0.85 + grip * 0.25);
    const drag = train.speedMps * 0.0085 + (train.speedMps * train.speedMps) * 0.00012;

    const dirSign = train.reverser === 0 ? 0 : train.reverser;
    let deltaV = (accelForce * dirSign - drag) * dt;
    if (train.speedMps > 0.02) {
      deltaV -= brakeForce * dt;
    } else if (train.speedMps < -0.02) {
      deltaV += brakeForce * dt;
    } else if (brakeForce > 0.1 || Math.abs(accelForce) < 0.02 || train.reverser === 0) {
      train.speedMps = 0;
      deltaV = 0;
    }

    train.speedMps += deltaV;
    const maxMps = spec.maxSpeedKmh / 3.6;
    train.speedMps = Math.max(-maxMps * 0.25, Math.min(maxMps, train.speedMps));

    if (Math.abs(train.speedMps) < 0.05 && brakeForce > 0.05) {
      train.speedMps = 0;
    }

    const prevZ = train.z;
    train.z += train.speedMps * train.direction * dt;

    // Loop around corridor cleanly when AI train finishes terminus so traffic stays alive
    const minBound = 180;
    const maxBound = CORRIDOR_LENGTH - 180;
    if (train.z > maxBound) {
      if (train.isPlayerControlled) {
        train.z = maxBound;
        train.speedMps = 0;
        train.status = 'TERMINATED';
      } else {
        train.z = 260;
        train.nextStopIndex = 0;
        train.timetable.forEach((stop) => {
          stop.departed = false;
          stop.actualArrivalMin = undefined;
          stop.actualDepartureMin = undefined;
        });
        train.dwellRemainingSec = 0;
        train.currentStationId = null;
        train.doorsOpen = false;
        train.delayMinutes = 0;
        train.status = 'RUNNING';
      }
    } else if (train.z < minBound) {
      if (train.isPlayerControlled) {
        train.z = minBound;
        train.speedMps = 0;
        train.status = 'TERMINATED';
      } else {
        train.z = CORRIDOR_LENGTH - 260;
        train.nextStopIndex = 0;
        train.timetable.forEach((stop) => {
          stop.departed = false;
          stop.actualArrivalMin = undefined;
          stop.actualDepartureMin = undefined;
        });
        train.dwellRemainingSec = 0;
        train.currentStationId = null;
        train.doorsOpen = false;
        train.delayMinutes = 0;
        train.status = 'RUNNING';
      }
    }

    // Detect SPAD (Signal Passed At Danger) for player train
    if (nextSig && nextSig.aspect === 'red' && !train.emergencyBrake && train.speedMps > 0.5) {
      const crossed =
        train.direction === 1
          ? prevZ < nextSig.z && train.z >= nextSig.z
          : prevZ > nextSig.z && train.z <= nextSig.z;
      if (crossed && !train.heldByControl) {
        train.spadCount += 1;
        train.score = Math.max(0, train.score - 15);
        train.emergencyBrake = true;
        this.addRadioMessage(
          'Control',
          'station_master',
          `ALERT: ${train.number} ${train.name} passed Signal ${nextSig.name} at RED! Emergency brake applied.`
        );
      }
    }

    // Update speed penalty score for player
    if (train.isPlayerControlled) {
      const kmh = Math.abs(train.speedMps) * 3.6;
      if (kmh > limitKmh + 8) {
        train.score = Math.max(0, train.score - dt * 1.2);
      }
      if (train.emergencyBrake) {
        train.status = 'EMERGENCY_STOP';
      } else if (train.heldByControl || this.globalHold) {
        train.status = 'HELD_AT_SIGNAL';
      } else if (Math.abs(train.speedMps) < 0.2 && train.currentStationId) {
        train.status = train.guardReady ? 'AT_PLATFORM' : 'WAITING_GUARD';
      } else if (Math.abs(train.speedMps) > 0.3) {
        train.status = train.delayMinutes > 3 ? 'DELAYED' : 'RUNNING';
      }
    }

    // Player-driven trains still update timetable records when they arrive
    // at the scheduled platform and when they actually depart.
    if (train.isPlayerControlled) {
      const scheduledStop = train.timetable[train.nextStopIndex];
      if (scheduledStop && !scheduledStop.departed) {
        const scheduledStation = getStationById(scheduledStop.stationId);
        if (scheduledStation) {
          const scheduledStopZ = scheduledStation.zCenter + train.direction * 32;
          const distanceToScheduledStop = (scheduledStopZ - train.z) * train.direction;
          const stoppedAtScheduledPlatform =
            Math.abs(distanceToScheduledStop) < 28 && Math.abs(train.speedMps) < 0.6;

          if (stoppedAtScheduledPlatform && scheduledStop.actualArrivalMin === undefined) {
            scheduledStop.actualArrivalMin = this.simTimeMinutes;
            train.delayMinutes = Math.max(0, this.simTimeMinutes - scheduledStop.scheduledArrivalMin);
            this.announceAtStation(
              scheduledStation.id,
              `Train number ${train.number}, ${train.name}, has arrived at Platform ${scheduledStop.platformNumber}.`
            );
          }

          if (
            scheduledStop.actualArrivalMin !== undefined &&
            !scheduledStop.departed &&
            !train.doorsOpen &&
            Math.abs(train.speedMps) > 0.5
          ) {
            scheduledStop.actualDepartureMin = this.simTimeMinutes;
            train.delayMinutes = Math.max(0, this.simTimeMinutes - scheduledStop.scheduledDepartureMin);
            scheduledStop.departed = true;
            train.nextStopIndex = Math.min(train.timetable.length - 1, train.nextStopIndex + 1);
            train.assignedPlatform = train.timetable[train.nextStopIndex]?.platformNumber ?? train.assignedPlatform;
            if (this.onHornCb) this.onHornCb(train);
          }

          if (stoppedAtScheduledPlatform) train.status = train.guardReady ? 'AT_PLATFORM' : 'WAITING_GUARD';
        }
      }
    }

    // Simulate actual passenger turnover while a passenger train is stopped
    // with its doors open. Boarding draws down the station queue; alighting
    // frees capacity and returns a small share of passengers to the platform.
    if (train.currentStationId && Math.abs(train.speedMps) < 0.2 && train.doorsOpen && !train.isFreight) {
      const crowd = this.stations.find((s) => s.stationId === train.currentStationId);
      if (crowd) {
        const boardingRate = Math.min(3.5, Math.max(0.4, crowd.waitingPassengers * 0.025));
        const alightingRate = Math.min(2.5, Math.max(0.25, train.passengersOnboard * 0.012));
        const boarding = Math.min(crowd.waitingPassengers, boardingRate * dt);
        const alighting = Math.min(train.passengersOnboard, alightingRate * dt);

        crowd.waitingPassengers = Math.max(0, crowd.waitingPassengers - boarding + alighting * 0.25);
        crowd.boardingNow = Math.min(18, crowd.boardingNow + boarding * 3.5);
        crowd.alightingNow = Math.min(14, crowd.alightingNow + alighting * 3.5);
        train.passengersOnboard = Math.max(
          0,
          Math.min(train.passengerCapacity, train.passengersOnboard + boarding - alighting)
        );
      }
    }

    // Delay accumulation when stopped outside a scheduled platform dwell
    if (
      Math.abs(train.speedMps) < 0.2 &&
      !train.doorsOpen &&
      (train.heldByControl || train.nextSignalAspect === 'red' || this.globalHold)
    ) {
      train.delayMinutes = Math.min(99, train.delayMinutes + (dt * Math.max(1, this.timeScale)) / 60);
    }
  }

  private runAiDriver(
    train: TrainEntity,
    dt: number,
    limitKmh: number,
    nextSig: SignalState | null,
    distanceM: number,
    grip: number
  ) {
    // Check if held by control or global hold
    if (train.heldByControl || this.globalHold) {
      train.throttleNotch = 0;
      train.brakePercent = 65;
      train.status = 'HELD_AT_SIGNAL';
      return;
    }

    // A train at a station cannot depart until the Guard has confirmed readiness.
    if (!train.guardReady && train.currentStationId) {
      train.throttleNotch = 0;
      train.brakePercent = 65;
      train.status = 'WAITING_GUARD';
      return;
    }

    const spec = LOCO_SPECS[train.locoModel];
    const currentMps = Math.abs(train.speedMps);
    const serviceBrakeDecel = Math.max(0.4, spec.brakeMps2 * (0.85 + grip * 0.25));

    // Calculate a braking curve instead of waiting until a fixed 220 m
    // distance. Fast trains need substantially more room to stop safely.
    if (nextSig && nextSig.aspect === 'red') {
      const safeBufferM = 35;
      const stoppingDistanceM = (currentMps * currentMps) / (2 * serviceBrakeDecel) + 55;
      if (distanceM <= stoppingDistanceM + 35) {
        const targetMps = Math.sqrt(2 * serviceBrakeDecel * Math.max(0, distanceM - safeBufferM));
        train.throttleNotch = 0;
        if (currentMps > targetMps + 0.35) {
          const availableDistanceM = Math.max(1, distanceM - safeBufferM);
          const requiredDecel = (currentMps * currentMps) / (2 * availableDistanceM);
          train.brakePercent = Math.min(100, Math.max(25, (requiredDecel / serviceBrakeDecel) * 100));
          train.status = 'APPROACHING';
        } else if (distanceM <= safeBufferM + 2 && currentMps < 0.45) {
          train.brakePercent = 65;
          train.status = 'HELD_AT_SIGNAL';
        } else {
          train.brakePercent = 0;
          train.status = 'APPROACHING';
        }
        return;
      }
    }

    const nextStop = train.timetable[train.nextStopIndex];
    if (nextStop && !nextStop.departed) {
      const st = getStationById(nextStop.stationId);
      if (st) {
        const stopZ = st.zCenter + train.direction * 32;
        const distToStop = (stopZ - train.z) * train.direction;

        // Dwell at the platform and respect the scheduled departure time.
        if (Math.abs(distToStop) < 28 && Math.abs(train.speedMps) < 0.6) {
          train.speedMps = 0;
          train.throttleNotch = 0;
          train.brakePercent = 45;
          train.doorsOpen = !train.isFreight;
          train.status = 'AT_PLATFORM';

          if (nextStop.actualArrivalMin === undefined) {
            nextStop.actualArrivalMin = this.simTimeMinutes;
            train.delayMinutes = Math.max(0, this.simTimeMinutes - nextStop.scheduledArrivalMin);
            train.dwellRemainingSec = nextStop.dwellSeconds;
            this.announceAtStation(
              st.id,
              `Train number ${train.number}, ${train.name}, is arriving at Platform ${nextStop.platformNumber}.`
            );
          }

          if (train.dwellRemainingSec > 0) {
            train.dwellRemainingSec = Math.max(0, train.dwellRemainingSec - dt);
          }

          const departureTimeReached = this.simTimeMinutes >= nextStop.scheduledDepartureMin;
          if (train.dwellRemainingSec <= 0 && departureTimeReached) {
            train.doorsOpen = false;
            nextStop.departed = true;
            nextStop.actualDepartureMin = this.simTimeMinutes;
            train.delayMinutes = Math.max(0, this.simTimeMinutes - nextStop.scheduledDepartureMin);
            train.nextStopIndex = Math.min(train.timetable.length - 1, train.nextStopIndex + 1);
            train.assignedPlatform = train.timetable[train.nextStopIndex]?.platformNumber ?? train.assignedPlatform;
            train.status = 'RUNNING';
            if (this.onHornCb) this.onHornCb(train);
          }
          return;
        }

        // Approach each timetable stop using the locomotive's service-brake
        // capability, rather than a fixed short-distance braking trigger.
        const stopBufferM = 8;
        const stoppingDistanceM = (currentMps * currentMps) / (2 * serviceBrakeDecel) + 45;
        if (distToStop > 0 && distToStop <= stoppingDistanceM + 40) {
          train.doorsOpen = false;
          const targetMps = Math.sqrt(2 * serviceBrakeDecel * Math.max(0, distToStop - stopBufferM));
          if (currentMps > targetMps + 0.4) {
            train.throttleNotch = 0;
            const availableDistanceM = Math.max(1, distToStop - stopBufferM);
            const requiredDecel = (currentMps * currentMps) / (2 * availableDistanceM);
            train.brakePercent = Math.min(100, Math.max(25, (requiredDecel / serviceBrakeDecel) * 100));
          } else {
            train.throttleNotch = currentMps < targetMps - 1.5 ? 3 : 0;
            train.brakePercent = 0;
          }
          train.status = 'APPROACHING';
          return;
        }
      }
    }

    // Normal cruising along line
    train.doorsOpen = false;
    const curKmh = Math.abs(train.speedMps) * 3.6;
    const targetKmh = Math.max(15, limitKmh - 4);
    if (curKmh < targetKmh - 3) {
      train.throttleNotch = curKmh < targetKmh - 20 ? 7 : 4;
      train.brakePercent = 0;
    } else if (curKmh > targetKmh + 3) {
      train.throttleNotch = 0;
      train.brakePercent = Math.min(70, (curKmh - targetKmh) * 3.5);
    } else {
      train.throttleNotch = 2;
      train.brakePercent = 0;
    }
    train.status = train.delayMinutes > 3 ? 'DELAYED' : 'RUNNING';
  }

  public setSignalOverride(signalId: string, override: 'auto' | 'hold_red' | 'force_green'): boolean {
    const sig = this.signals.find((s) => s.id === signalId);
    if (!sig) return false;

    // Recalculate occupancy before accepting a manual clear. A signal must
    // never be forced green when its block or the protected approach is unsafe.
    this.updateSignalsAndConflicts();
    if (override === 'force_green' && (this.globalHold || sig.autoAspect !== 'green')) {
      return false;
    }

    sig.manualOverride = override;
    this.updateSignalsAndConflicts();
    return true;
  }

  private syncTrackRouting(train: TrainEntity) {
    // Ensure trains never drive onto grass outside station loop turnouts
    const insideAnyLoopStation = STATIONS.some((st) => {
      const hasLoop = st.platforms.some(
        (p) => p.trackLine === (train.direction === 1 ? 'UP_LOOP' : 'DN_LOOP')
      );
      return hasLoop && train.z >= st.zStart - 60 && train.z <= st.zEnd + 60;
    });

    if (!insideAnyLoopStation) {
      if (train.trackLine === 'UP_LOOP') train.trackLine = 'UP_MAIN';
      if (train.trackLine === 'DN_LOOP') train.trackLine = 'DN_MAIN';
      return;
    }

    // If entering a station whose assigned stop uses a loop platform, switch to it cleanly
    const activeStation = STATIONS.find(
      (st) => train.z >= st.zStart - 55 && train.z <= st.zEnd + 55
    );
    if (!activeStation) return;
    const stop = train.timetable.find((s) => s.stationId === activeStation.id && !s.departed);
    if (!stop) return;
    const pfDef = activeStation.platforms.find((p) => p.number === stop.platformNumber);
    if (!pfDef) return;

    const sameDir =
      (train.direction === 1 && pfDef.trackLine.startsWith('UP')) ||
      (train.direction === -1 && pfDef.trackLine.startsWith('DN'));
    if (sameDir && Math.abs(train.z - activeStation.zCenter) > 120) {
      train.trackLine = pfDef.trackLine;
    }
  }

  public assignPlatform(trainId: string, stationId: string, platformNumber: number) {
    const train = this.trains.find((t) => t.id === trainId);
    const station = getStationById(stationId);
    if (!train || !station) return;
    const stop = train.timetable.find((s) => s.stationId === stationId);
    if (stop) {
      stop.platformNumber = platformNumber;
    }
    train.assignedPlatform = platformNumber;
    const pfDef = station.platforms.find((p) => p.number === platformNumber);
    if (pfDef && Math.abs(train.speedMps) < 1 && train.currentStationId === stationId) {
      train.trackLine = pfDef.trackLine;
    }
    this.updateSignalsAndConflicts();
    this.announceAtStation(
      stationId,
      `Platform change: Train ${train.number} ${train.name} will now arrive at Platform ${platformNumber}.`
    );
  }

  public applyRemoteTrainSync(
    trainId: string,
    patch: Partial<
      Pick<
        TrainEntity,
        'z' | 'speedMps' | 'throttleNotch' | 'brakePercent' | 'emergencyBrake' | 'doorsOpen' | 'pantographUp' | 'trackLine' | 'guardReady' | 'heldByControl'
      >
    >
  ) {
    const tr = this.trains.find((t) => t.id === trainId);
    if (!tr) return;
    Object.assign(tr, patch);
  }

  public announceAtStation(stationId: string, text: string) {
    const st = getStationById(stationId);
    if (!st) return;
    const event: AnnouncementEvent = {
      id: `ann-${Date.now()}-${this.idCounter++}`,
      stationId,
      stationCode: st.code,
      text,
      timestampReal: Date.now(),
    };
    this.announcements.unshift(event);
    if (this.announcements.length > MAX_ANNOUNCEMENTS) {
      this.announcements.length = MAX_ANNOUNCEMENTS;
    }
    const crowd = this.stations.find((s) => s.stationId === stationId);
    if (crowd) {
      crowd.lastAnnouncement = text;
      crowd.lastAnnouncementTime = event.timestampReal;
    }
    if (this.onAnnouncementCb) this.onAnnouncementCb(event);
  }

  public addRadioMessage(
    senderName: string,
    senderRole: RadioMessage['senderRole'],
    text: string,
    channel = 'CORRIDOR',
    isRemote = false
  ) {
    const msg: RadioMessage = {
      id: `msg-${Date.now()}-${this.idCounter++}`,
      senderName,
      senderRole,
      channel,
      text,
      timestampSimMin: this.simTimeMinutes,
      timestampReal: Date.now(),
      isRemote,
    };
    this.radioLog.push(msg);
    if (this.radioLog.length > MAX_RADIO_LOG) {
      this.radioLog.shift();
    }
    return msg;
  }

  public updateGuardChecklist(trainId: string, patch: Partial<TrainEntity['guardChecklist']>) {
    const t = this.trains.find((tr) => tr.id === trainId);
    if (!t) return;
    t.guardChecklist = { ...t.guardChecklist, ...patch };
    const allOk =
      t.guardChecklist.brakesTested &&
      t.guardChecklist.doorsClosed &&
      t.guardChecklist.tailLampLit &&
      t.guardChecklist.lineClearConfirmed &&
      t.guardChecklist.boardingComplete;
    if (patch.doorsClosed !== undefined) {
      t.doorsOpen = !patch.doorsClosed;
    }
    if (allOk && t.guardReady === false) {
      // Ready to dispatch explicitly
    }
  }

  public dispatchFromGuard(trainId: string): boolean {
    const t = this.trains.find((tr) => tr.id === trainId);
    if (!t) return false;

    const checklistComplete =
      t.guardChecklist.brakesTested &&
      t.guardChecklist.doorsClosed &&
      t.guardChecklist.tailLampLit &&
      t.guardChecklist.lineClearConfirmed &&
      t.guardChecklist.boardingComplete;

    // Dispatch is only valid after every readiness item is confirmed and the
    // train is stationary at its scheduled platform with its doors closed.
    const station = t.currentStationId ? getStationById(t.currentStationId) : null;
    const scheduledStop = t.timetable[t.nextStopIndex];
    const platformStopZ = station ? station.zCenter + t.direction * 32 : Number.NaN;
    const atAssignedPlatform =
      Boolean(station && scheduledStop && scheduledStop.stationId === station.id) &&
      Math.abs(t.z - platformStopZ) < 28;
    if (
      !checklistComplete ||
      !atAssignedPlatform ||
      t.doorsOpen ||
      Math.abs(t.speedMps) >= 0.2
    ) {
      return false;
    }

    t.guardReady = true;
    t.brakePercent = 0;
    t.status = 'AT_PLATFORM';
    this.addRadioMessage(
      `${t.number} Guard`,
      'guard',
      `All Right! Guard readiness confirmed for ${t.number} ${t.name}. Awaiting the driver's departure procedure.`
    );
    if (this.onHornCb) this.onHornCb(t);
    return true;
  }

  public inspectPassenger(passengerId: string, action: 'verify' | 'fine' | 'upgrade') {
    const rec = this.tteRecords.find((p) => p.id === passengerId);
    if (!rec) return;
    // Prevent repeated button presses from issuing the same action or
    // crediting the same fine/upgrade more than once.
    if (action === 'fine' && rec.status === 'FINED') return;
    if (action === 'upgrade' && rec.status === 'CONFIRMED') return;
    if (action === 'verify' && rec.status === 'VERIFIED') return;
    if (rec.status === 'FINED' || rec.status === 'VERIFIED') return;

    if (!rec.checked) {
      this.tteInspectedCount += 1;
      rec.checked = true;
    }
    if (action === 'verify') {
      rec.status = 'VERIFIED';
    } else if (action === 'fine') {
      const charge = rec.status === 'TICKETLESS' ? rec.fineInr || 1000 : 440;
      this.tteRevenueInr += charge;
      rec.status = 'FINED';
    } else if (action === 'upgrade') {
      if (rec.status !== 'RAC' && rec.status !== 'WL') return;
      rec.status = 'CONFIRMED';
      rec.coach = 'A1';
      rec.berth = '21 LB';
      this.tteRevenueInr += 650;
    }
  }

  public answerPassengerEnquiry(passengerId: string) {
    const rec = this.tteRecords.find((p) => p.id === passengerId);
    const activeTrain = this.trains.find((t) => t.id === this.activeTrainId) ?? this.trains[0];
    if (!rec || !activeTrain) return;

    const cnbStop = activeTrain.timetable.find((s) => s.stationCode === 'CNB');
    const pryjStop = activeTrain.timetable.find((s) => s.stationCode === 'PRYJ');
    if (rec.enquiryText?.includes('Kanpur')) {
      rec.enquiryReply = `Scheduled arrival at Kanpur Central is ${formatSimTime(
        cnbStop?.scheduledArrivalMin ?? 534
      )} on Platform ${cnbStop?.platformNumber ?? 2}. Current delay: ${Math.round(activeTrain.delayMinutes)} min.`;
    } else if (rec.enquiryText?.includes('Prayagraj')) {
      rec.enquiryReply = `Train ${activeTrain.number} is assigned to Platform ${
        pryjStop?.platformNumber ?? 2
      } at Prayagraj Junction.`;
    } else if (rec.enquiryText?.includes('upgrade')) {
      rec.enquiryReply = `Vacant berth A1-21 LB available. Regularization fee ₹650 applies.`;
    } else {
      rec.enquiryReply = `Excess Fare Ticket (EFT) can be issued right here for ₹${rec.fineInr || 500}.`;
    }
    rec.enquiryAnswered = true;
  }

  public applySnapshot(snapshot: SimulationSnapshot) {
    const preferredTrainId = this.activeTrainId;
    const preferredStationId = this.activeStationId;

    this.simTimeMinutes = snapshot.simTimeMinutes;
    this.timeScale = snapshot.timeScale;
    this.paused = snapshot.paused;
    this.weather = snapshot.weather;
    this.globalHold = snapshot.globalHold;
    this.stations = snapshot.stations.map((station) => ({ ...station }));
    this.signals = snapshot.signals.map((signal) => ({ ...signal }));
    this.trains = snapshot.trains.map((train) => ({
      ...train,
      guardChecklist: { ...train.guardChecklist },
      timetable: train.timetable.map((stop) => ({ ...stop })),
    }));
    this.radioLog = snapshot.radioLog.map((message) => ({ ...message }));
    this.announcements = snapshot.announcements.map((event) => ({ ...event }));
    this.conflictWarnings = [...snapshot.conflictWarnings];
    this.tteRecords = snapshot.tteRecords.map((record) => ({ ...record }));
    this.tteRevenueInr = snapshot.tteRevenueInr;
    this.tteInspectedCount = snapshot.tteInspectedCount;

    // The active camera/selection is local to each player, not shared room state.
    this.activeTrainId = this.trains.some((train) => train.id === preferredTrainId)
      ? preferredTrainId
      : snapshot.activeTrainId;
    this.activeStationId = this.stations.some((station) => station.stationId === preferredStationId)
      ? preferredStationId
      : snapshot.activeStationId;
  }

  public getSnapshot(): SimulationSnapshot {
    return {
      simTimeMinutes: this.simTimeMinutes,
      timeScale: this.timeScale,
      paused: this.paused,
      weather: this.weather,
      globalHold: this.globalHold,
      stations: this.stations.map((s) => ({ ...s })),
      signals: this.signals.map((s) => ({ ...s })),
      trains: this.trains.map((t) => ({
        ...t,
        guardChecklist: { ...t.guardChecklist },
        timetable: t.timetable.map((st) => ({ ...st })),
      })),
      radioLog: this.radioLog.slice(-40),
      announcements: this.announcements.slice(0, 10),
      conflictWarnings: [...this.conflictWarnings],
      tteRecords: this.tteRecords.map((r) => ({ ...r })),
      tteRevenueInr: this.tteRevenueInr,
      tteInspectedCount: this.tteInspectedCount,
      activeTrainId: this.activeTrainId,
      activeStationId: this.activeStationId,
    };
  }
}

export function formatSimTime(minutes: number): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
