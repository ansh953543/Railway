import {
  LocomotiveModel,
  PassengerRecord,
  SignalState,
  SpeedZone,
  StationDef,
  TrackLine,
  TrainEntity,
} from '../types/railway';

export const CORRIDOR_LENGTH = 4800;
export const RAIL_TOP_Y = 0.42;
export const UP_MAIN_X = -2.6;
export const DN_MAIN_X = 2.6;
export const UP_LOOP_X = -11.8;
export const DN_LOOP_X = 11.8;
export const YARD_WEST_X = -26.5;
export const YARD_EAST_X = 26.5;

export const BRIDGE_START_Z = 2120;
export const BRIDGE_END_Z = 2440;
export const TUNNEL_START_Z = 3620;
export const TUNNEL_END_Z = 3880;

export const LOCO_SPECS: Record<
  LocomotiveModel,
  {
    label: string;
    type: 'Electric' | 'Diesel' | 'EMU';
    powerHp: number;
    maxSpeedKmh: number;
    accelMps2: number;
    brakeMps2: number;
    colorHex: number;
    accentHex: number;
    description: string;
  }
> = {
  'WAP-7': {
    label: 'WAP-7 Electric',
    type: 'Electric',
    powerHp: 6350,
    maxSpeedKmh: 130,
    accelMps2: 0.78,
    brakeMps2: 1.05,
    colorHex: 0xefefef,
    accentHex: 0xc81e1e,
    description: 'Premier 3-phase electric passenger locomotive',
  },
  'WDP-4D': {
    label: 'WDP-4D Diesel',
    type: 'Diesel',
    powerHp: 4500,
    maxSpeedKmh: 120,
    accelMps2: 0.62,
    brakeMps2: 0.96,
    colorHex: 0x164e9c,
    accentHex: 0x7dd3fc,
    description: 'Dual-cab heavy diesel-electric express locomotive',
  },
  'WAG-9': {
    label: 'WAG-9 Freight',
    type: 'Electric',
    powerHp: 6120,
    maxSpeedKmh: 95,
    accelMps2: 0.42,
    brakeMps2: 0.72,
    colorHex: 0x1f6f3d,
    accentHex: 0xfacc15,
    description: 'Heavy-haul electric freight locomotive',
  },
  'VB-200': {
    label: 'Vande Bharat EMU',
    type: 'EMU',
    powerHp: 8500,
    maxSpeedKmh: 160,
    accelMps2: 1.05,
    brakeMps2: 1.25,
    colorHex: 0xf4f6f8,
    accentHex: 0x0b5cab,
    description: 'Semi-high-speed aerodynamic trainset',
  },
};

export const STATIONS: StationDef[] = [
  {
    id: 'ndls',
    code: 'NDLS',
    name: 'New Delhi Junction',
    hindiName: 'नई दिल्ली जंक्शन',
    zCenter: 520,
    zStart: 380,
    zEnd: 660,
    isMajor: true,
    isTerminus: false,
    hasLocoShed: true,
    hasYard: true,
    platforms: [
      { id: 'ndls-p1', stationId: 'ndls', number: 1, label: 'PF 1 (UP Loop)', trackLine: 'UP_LOOP', xCenter: -16.7, width: 6.1, zStart: 380, zEnd: 660, side: 'west' },
      { id: 'ndls-p2', stationId: 'ndls', number: 2, label: 'PF 2 (UP Main)', trackLine: 'UP_MAIN', xCenter: -7.2, width: 5.5, zStart: 380, zEnd: 660, side: 'west' },
      { id: 'ndls-p3', stationId: 'ndls', number: 3, label: 'PF 3 (DN Main)', trackLine: 'DN_MAIN', xCenter: 7.2, width: 5.5, zStart: 380, zEnd: 660, side: 'east' },
      { id: 'ndls-p4', stationId: 'ndls', number: 4, label: 'PF 4 (DN Loop)', trackLine: 'DN_LOOP', xCenter: 16.4, width: 5.5, zStart: 380, zEnd: 660, side: 'east' },
    ],
  },
  {
    id: 'gzb',
    code: 'GZB',
    name: 'Ghaziabad Halt',
    hindiName: 'गाज़ियाबाद स्टेशन',
    zCenter: 1650,
    zStart: 1540,
    zEnd: 1760,
    isMajor: false,
    isTerminus: false,
    hasLocoShed: false,
    hasYard: false,
    platforms: [
      { id: 'gzb-p1', stationId: 'gzb', number: 1, label: 'PF 1 (UP Main)', trackLine: 'UP_MAIN', xCenter: -7.2, width: 5.5, zStart: 1540, zEnd: 1760, side: 'west' },
      { id: 'gzb-p2', stationId: 'gzb', number: 2, label: 'PF 2 (DN Main)', trackLine: 'DN_MAIN', xCenter: 7.2, width: 5.5, zStart: 1540, zEnd: 1760, side: 'east' },
    ],
  },
  {
    id: 'cnb',
    code: 'CNB',
    name: 'Kanpur Central',
    hindiName: 'कानपुर सेंट्रल',
    zCenter: 3050,
    zStart: 2910,
    zEnd: 3190,
    isMajor: true,
    isTerminus: false,
    hasLocoShed: true,
    hasYard: true,
    platforms: [
      { id: 'cnb-p1', stationId: 'cnb', number: 1, label: 'PF 1 (UP Loop)', trackLine: 'UP_LOOP', xCenter: -16.7, width: 6.1, zStart: 2910, zEnd: 3190, side: 'west' },
      { id: 'cnb-p2', stationId: 'cnb', number: 2, label: 'PF 2 (UP Main)', trackLine: 'UP_MAIN', xCenter: -7.2, width: 5.5, zStart: 2910, zEnd: 3190, side: 'west' },
      { id: 'cnb-p3', stationId: 'cnb', number: 3, label: 'PF 3 (DN Main)', trackLine: 'DN_MAIN', xCenter: 7.2, width: 5.5, zStart: 2910, zEnd: 3190, side: 'east' },
    ],
  },
  {
    id: 'pryj',
    code: 'PRYJ',
    name: 'Prayagraj Junction',
    hindiName: 'प्रयागराज जंक्शन',
    zCenter: 4380,
    zStart: 4240,
    zEnd: 4520,
    isMajor: true,
    isTerminus: true,
    hasLocoShed: false,
    hasYard: true,
    platforms: [
      { id: 'pryj-p1', stationId: 'pryj', number: 1, label: 'PF 1 (UP Loop)', trackLine: 'UP_LOOP', xCenter: -16.7, width: 6.1, zStart: 4240, zEnd: 4520, side: 'west' },
      { id: 'pryj-p2', stationId: 'pryj', number: 2, label: 'PF 2 (UP Main)', trackLine: 'UP_MAIN', xCenter: -7.2, width: 5.5, zStart: 4240, zEnd: 4520, side: 'west' },
      { id: 'pryj-p3', stationId: 'pryj', number: 3, label: 'PF 3 (DN Main)', trackLine: 'DN_MAIN', xCenter: 7.2, width: 5.5, zStart: 4240, zEnd: 4520, side: 'east' },
    ],
  },
];

export const SPEED_ZONES: SpeedZone[] = [
  { id: 'sz-ndls', label: 'NDLS Yard Limit', zStart: 260, zEnd: 740, maxKmh: 65 },
  { id: 'sz-gzb', label: 'GZB Approach', zStart: 1480, zEnd: 1820, maxKmh: 90 },
  { id: 'sz-bridge', label: 'Ganga Bridge Caution', zStart: 2060, zEnd: 2490, maxKmh: 75 },
  { id: 'sz-cnb', label: 'CNB Junction Limit', zStart: 2800, zEnd: 3260, maxKmh: 60 },
  { id: 'sz-tunnel', label: 'Vindhya Tunnel Limit', zStart: 3570, zEnd: 3930, maxKmh: 80 },
  { id: 'sz-pryj', label: 'PRYJ Terminus Entry', zStart: 4180, zEnd: 4700, maxKmh: 50 },
];

export function getStationById(id: string): StationDef | undefined {
  return STATIONS.find((s) => s.id === id);
}

export function getTrackX(trackLine: TrackLine): number {
  switch (trackLine) {
    case 'UP_MAIN':
      return UP_MAIN_X;
    case 'DN_MAIN':
      return DN_MAIN_X;
    case 'UP_LOOP':
      return UP_LOOP_X;
    case 'DN_LOOP':
      return DN_LOOP_X;
  }
}

export function getSpeedLimitAt(z: number, trackLine: TrackLine, trainMaxKmh: number): number {
  let limit = trainMaxKmh;
  if (trackLine === 'UP_LOOP' || trackLine === 'DN_LOOP') {
    limit = Math.min(limit, 35);
  }
  for (const zone of SPEED_ZONES) {
    if (z >= zone.zStart && z <= zone.zEnd) {
      limit = Math.min(limit, zone.maxKmh);
    }
  }
  return limit;
}

export function createInitialSignals(): SignalState[] {
  const upZ = [340, 720, 1140, 1500, 1840, 2100, 2520, 2860, 3260, 3580, 3960, 4200];
  const dnZ = [4560, 4180, 3920, 3540, 3220, 2840, 2480, 2060, 1780, 1460, 1080, 700];

  const signals: SignalState[] = [];
  upZ.forEach((z, idx) => {
    const nextZ = idx < upZ.length - 1 ? upZ[idx + 1] : CORRIDOR_LENGTH;
    const st = STATIONS.find((s) => Math.abs(s.zStart - z) < 80 || Math.abs(s.zEnd - z) < 80);
    signals.push({
      id: `SIG-U${idx + 1}`,
      name: `U-${String(idx + 1).padStart(2, '0')}`,
      trackLine: 'UP_MAIN',
      direction: 1,
      z,
      blockEndZ: nextZ,
      stationId: st?.id,
      autoAspect: 'green',
      manualOverride: 'auto',
      aspect: 'green',
      occupiedByTrainId: null,
    });
  });

  dnZ.forEach((z, idx) => {
    const nextZ = idx < dnZ.length - 1 ? dnZ[idx + 1] : 0;
    const st = STATIONS.find((s) => Math.abs(s.zStart - z) < 80 || Math.abs(s.zEnd - z) < 80);
    signals.push({
      id: `SIG-D${idx + 1}`,
      name: `D-${String(idx + 1).padStart(2, '0')}`,
      trackLine: 'DN_MAIN',
      direction: -1,
      z,
      blockEndZ: nextZ,
      stationId: st?.id,
      autoAspect: 'green',
      manualOverride: 'auto',
      aspect: 'green',
      occupiedByTrainId: null,
    });
  });

  return signals;
}

function makeDefaultChecklist(ready = true) {
  return {
    brakesTested: ready,
    doorsClosed: ready,
    tailLampLit: true,
    lineClearConfirmed: ready,
    boardingComplete: ready,
  };
}

export function createInitialTrains(): TrainEntity[] {
  const coachLen = 19.5;
  const locoLen = 18.5;

  return [
    {
      id: 't-12951',
      number: '12951',
      name: 'Mumbai Rajdhani Express',
      origin: 'NDLS',
      destination: 'PRYJ',
      locoModel: 'WAP-7',
      coachStyle: 'LHB_RAJDHANI',
      coachCount: 6,
      coachLabels: ['EOG', 'A1', 'B1', 'B2', 'PC', 'SLR'],
      isFreight: false,
      priority: 'SUPERFAST',
      trackLine: 'UP_MAIN',
      direction: 1,
      z: 552,
      lengthM: locoLen + 6 * coachLen,
      speedMps: 0,
      maxSpeedKmh: 130,
      currentSpeedLimitKmh: 65,
      throttleNotch: 0,
      brakePercent: 25,
      emergencyBrake: false,
      reverser: 1,
      headlightOn: true,
      wipersOn: false,
      pantographUp: true,
      sanderOn: false,
      doorsOpen: true,
      hornActive: false,
      isPlayerControlled: true,
      status: 'WAITING_GUARD',
      delayMinutes: 0,
      assignedPlatform: 2,
      currentStationId: 'ndls',
      nextStopIndex: 0,
      dwellRemainingSec: 18,
      guardReady: false,
      guardChecklist: {
        brakesTested: true,
        doorsClosed: false,
        tailLampLit: true,
        lineClearConfirmed: false,
        boardingComplete: true,
      },
      passengersOnboard: 384,
      passengerCapacity: 460,
      timetable: [
        { stationId: 'ndls', stationCode: 'NDLS', platformNumber: 2, scheduledArrivalMin: 505, scheduledDepartureMin: 512, dwellSeconds: 18, actualArrivalMin: 505, departed: false },
        { stationId: 'gzb', stationCode: 'GZB', platformNumber: 1, scheduledArrivalMin: 519, scheduledDepartureMin: 522, dwellSeconds: 14, departed: false },
        { stationId: 'cnb', stationCode: 'CNB', platformNumber: 2, scheduledArrivalMin: 534, scheduledDepartureMin: 538, dwellSeconds: 20, departed: false },
        { stationId: 'pryj', stationCode: 'PRYJ', platformNumber: 2, scheduledArrivalMin: 550, scheduledDepartureMin: 560, dwellSeconds: 30, departed: false },
      ],
      nextSignalId: 'SIG-U2',
      nextSignalAspect: 'green',
      nextSignalDistanceM: 130,
      spadCount: 0,
      heldByControl: false,
      score: 100,
    },
    {
      id: 't-22436',
      number: '22436',
      name: 'Vande Bharat Express',
      origin: 'NDLS',
      destination: 'PRYJ',
      locoModel: 'VB-200',
      coachStyle: 'VANDE_BHARAT',
      coachCount: 5,
      coachLabels: ['C1', 'C2', 'E1', 'C3', 'C4'],
      isFreight: false,
      priority: 'SUPERFAST',
      trackLine: 'UP_MAIN',
      direction: 1,
      z: 1420,
      lengthM: locoLen + 5 * coachLen,
      speedMps: 24,
      maxSpeedKmh: 160,
      currentSpeedLimitKmh: 130,
      throttleNotch: 6,
      brakePercent: 0,
      emergencyBrake: false,
      reverser: 1,
      headlightOn: true,
      wipersOn: false,
      pantographUp: true,
      sanderOn: false,
      doorsOpen: false,
      hornActive: false,
      isPlayerControlled: false,
      status: 'RUNNING',
      delayMinutes: 1,
      assignedPlatform: 1,
      currentStationId: null,
      nextStopIndex: 1,
      dwellRemainingSec: 0,
      guardReady: true,
      guardChecklist: makeDefaultChecklist(true),
      passengersOnboard: 342,
      passengerCapacity: 400,
      timetable: [
        { stationId: 'ndls', stationCode: 'NDLS', platformNumber: 1, scheduledArrivalMin: 495, scheduledDepartureMin: 500, dwellSeconds: 15, actualArrivalMin: 495, actualDepartureMin: 500, departed: true },
        { stationId: 'gzb', stationCode: 'GZB', platformNumber: 1, scheduledArrivalMin: 511, scheduledDepartureMin: 513, dwellSeconds: 12, departed: false },
        { stationId: 'cnb', stationCode: 'CNB', platformNumber: 2, scheduledArrivalMin: 525, scheduledDepartureMin: 528, dwellSeconds: 16, departed: false },
        { stationId: 'pryj', stationCode: 'PRYJ', platformNumber: 2, scheduledArrivalMin: 540, scheduledDepartureMin: 550, dwellSeconds: 25, departed: false },
      ],
      nextSignalId: 'SIG-U4',
      nextSignalAspect: 'green',
      nextSignalDistanceM: 80,
      spadCount: 0,
      heldByControl: false,
      score: 100,
    },
    {
      id: 't-12004',
      number: '12004',
      name: 'Lucknow Shatabdi',
      origin: 'PRYJ',
      destination: 'NDLS',
      locoModel: 'WAP-7',
      coachStyle: 'LHB_SHATABDI',
      coachCount: 5,
      coachLabels: ['EOG', 'C1', 'C2', 'E1', 'SLR'],
      isFreight: false,
      priority: 'EXPRESS',
      trackLine: 'DN_MAIN',
      direction: -1,
      z: 1960,
      lengthM: locoLen + 5 * coachLen,
      speedMps: 22,
      maxSpeedKmh: 130,
      currentSpeedLimitKmh: 130,
      throttleNotch: 5,
      brakePercent: 0,
      emergencyBrake: false,
      reverser: 1,
      headlightOn: true,
      wipersOn: false,
      pantographUp: true,
      sanderOn: false,
      doorsOpen: false,
      hornActive: false,
      isPlayerControlled: false,
      status: 'RUNNING',
      delayMinutes: 0,
      assignedPlatform: 2,
      currentStationId: null,
      nextStopIndex: 2,
      dwellRemainingSec: 0,
      guardReady: true,
      guardChecklist: makeDefaultChecklist(true),
      passengersOnboard: 295,
      passengerCapacity: 380,
      timetable: [
        { stationId: 'pryj', stationCode: 'PRYJ', platformNumber: 3, scheduledArrivalMin: 486, scheduledDepartureMin: 492, dwellSeconds: 18, departed: true },
        { stationId: 'cnb', stationCode: 'CNB', platformNumber: 3, scheduledArrivalMin: 502, scheduledDepartureMin: 505, dwellSeconds: 16, departed: true },
        { stationId: 'gzb', stationCode: 'GZB', platformNumber: 2, scheduledArrivalMin: 514, scheduledDepartureMin: 516, dwellSeconds: 12, departed: false },
        { stationId: 'ndls', stationCode: 'NDLS', platformNumber: 3, scheduledArrivalMin: 526, scheduledDepartureMin: 538, dwellSeconds: 25, departed: false },
      ],
      nextSignalId: 'SIG-D9',
      nextSignalAspect: 'green',
      nextSignalDistanceM: 180,
      spadCount: 0,
      heldByControl: false,
      score: 100,
    },
    {
      id: 't-12418',
      number: '12418',
      name: 'Prayagraj Express',
      origin: 'PRYJ',
      destination: 'NDLS',
      locoModel: 'WDP-4D',
      coachStyle: 'ICF_BLUE',
      coachCount: 6,
      coachLabels: ['SLR', 'S1', 'S2', 'B1', 'A1', 'GS'],
      isFreight: false,
      priority: 'EXPRESS',
      trackLine: 'DN_MAIN',
      direction: -1,
      z: 3018,
      lengthM: locoLen + 6 * coachLen,
      speedMps: 0,
      maxSpeedKmh: 120,
      currentSpeedLimitKmh: 60,
      throttleNotch: 0,
      brakePercent: 40,
      emergencyBrake: false,
      reverser: 1,
      headlightOn: true,
      wipersOn: false,
      pantographUp: false,
      sanderOn: false,
      doorsOpen: true,
      hornActive: false,
      isPlayerControlled: false,
      status: 'AT_PLATFORM',
      delayMinutes: 4,
      assignedPlatform: 3,
      currentStationId: 'cnb',
      nextStopIndex: 1,
      dwellRemainingSec: 12,
      guardReady: true,
      guardChecklist: makeDefaultChecklist(true),
      passengersOnboard: 420,
      passengerCapacity: 520,
      timetable: [
        { stationId: 'pryj', stationCode: 'PRYJ', platformNumber: 3, scheduledArrivalMin: 492, scheduledDepartureMin: 497, dwellSeconds: 18, departed: true },
        { stationId: 'cnb', stationCode: 'CNB', platformNumber: 3, scheduledArrivalMin: 506, scheduledDepartureMin: 511, dwellSeconds: 18, actualArrivalMin: 510, departed: false },
        { stationId: 'gzb', stationCode: 'GZB', platformNumber: 2, scheduledArrivalMin: 523, scheduledDepartureMin: 526, dwellSeconds: 14, departed: false },
        { stationId: 'ndls', stationCode: 'NDLS', platformNumber: 3, scheduledArrivalMin: 536, scheduledDepartureMin: 548, dwellSeconds: 25, departed: false },
      ],
      nextSignalId: 'SIG-D6',
      nextSignalAspect: 'green',
      nextSignalDistanceM: 250,
      spadCount: 0,
      heldByControl: false,
      score: 100,
    },
    {
      id: 't-40211',
      number: '40211',
      name: 'Ganga Freight Special',
      origin: 'NDLS',
      destination: 'PRYJ',
      locoModel: 'WAG-9',
      coachStyle: 'FREIGHT',
      coachCount: 7,
      coachLabels: ['BOXN1', 'BOXN2', 'CON1', 'CON2', 'BOXN3', 'CON3', 'BV'],
      isFreight: true,
      priority: 'FREIGHT',
      trackLine: 'UP_LOOP',
      direction: 1,
      z: 552,
      lengthM: locoLen + 7 * coachLen,
      speedMps: 0,
      maxSpeedKmh: 95,
      currentSpeedLimitKmh: 35,
      throttleNotch: 0,
      brakePercent: 55,
      emergencyBrake: false,
      reverser: 1,
      headlightOn: true,
      wipersOn: false,
      pantographUp: true,
      sanderOn: false,
      doorsOpen: false,
      hornActive: false,
      isPlayerControlled: false,
      status: 'ON_TIME',
      delayMinutes: 0,
      assignedPlatform: 1,
      currentStationId: 'ndls',
      nextStopIndex: 0,
      dwellRemainingSec: 12,
      guardReady: true,
      guardChecklist: makeDefaultChecklist(true),
      passengersOnboard: 0,
      passengerCapacity: 0,
      timetable: [
        { stationId: 'ndls', stationCode: 'NDLS', platformNumber: 1, scheduledArrivalMin: 500, scheduledDepartureMin: 515, dwellSeconds: 25, departed: false },
        { stationId: 'gzb', stationCode: 'GZB', platformNumber: 1, scheduledArrivalMin: 525, scheduledDepartureMin: 528, dwellSeconds: 10, departed: false },
        { stationId: 'cnb', stationCode: 'CNB', platformNumber: 1, scheduledArrivalMin: 540, scheduledDepartureMin: 546, dwellSeconds: 20, departed: false },
        { stationId: 'pryj', stationCode: 'PRYJ', platformNumber: 1, scheduledArrivalMin: 558, scheduledDepartureMin: 570, dwellSeconds: 30, departed: false },
      ],
      nextSignalId: 'SIG-U2',
      nextSignalAspect: 'green',
      nextSignalDistanceM: 105,
      spadCount: 0,
      heldByControl: false,
      score: 100,
    },
    {
      id: 't-12302',
      number: '12302',
      name: 'Howrah Rajdhani',
      origin: 'PRYJ',
      destination: 'NDLS',
      locoModel: 'WAP-7',
      coachStyle: 'LHB_RAJDHANI',
      coachCount: 6,
      coachLabels: ['EOG', 'A1', 'A2', 'B1', 'B2', 'SLR'],
      isFreight: false,
      priority: 'SUPERFAST',
      trackLine: 'DN_MAIN',
      direction: -1,
      z: 4280,
      lengthM: locoLen + 6 * coachLen,
      speedMps: 10,
      maxSpeedKmh: 130,
      currentSpeedLimitKmh: 50,
      throttleNotch: 3,
      brakePercent: 0,
      emergencyBrake: false,
      reverser: 1,
      headlightOn: true,
      wipersOn: false,
      pantographUp: true,
      sanderOn: false,
      doorsOpen: false,
      hornActive: false,
      isPlayerControlled: false,
      status: 'RUNNING',
      delayMinutes: 2,
      assignedPlatform: 3,
      currentStationId: 'pryj',
      nextStopIndex: 1,
      dwellRemainingSec: 0,
      guardReady: true,
      guardChecklist: makeDefaultChecklist(true),
      passengersOnboard: 410,
      passengerCapacity: 460,
      timetable: [
        { stationId: 'pryj', stationCode: 'PRYJ', platformNumber: 3, scheduledArrivalMin: 502, scheduledDepartureMin: 508, dwellSeconds: 15, actualDepartureMin: 510, departed: true },
        { stationId: 'cnb', stationCode: 'CNB', platformNumber: 3, scheduledArrivalMin: 520, scheduledDepartureMin: 524, dwellSeconds: 16, departed: false },
        { stationId: 'gzb', stationCode: 'GZB', platformNumber: 2, scheduledArrivalMin: 536, scheduledDepartureMin: 538, dwellSeconds: 12, departed: false },
        { stationId: 'ndls', stationCode: 'NDLS', platformNumber: 3, scheduledArrivalMin: 549, scheduledDepartureMin: 560, dwellSeconds: 25, departed: false },
      ],
      nextSignalId: 'SIG-D2',
      nextSignalAspect: 'green',
      nextSignalDistanceM: 100,
      spadCount: 0,
      heldByControl: false,
      score: 100,
    },
  ];
}

export function createInitialTteRecords(): PassengerRecord[] {
  return [
    { id: 'p-1', pnr: '2841920451', name: 'Rajesh Sharma', age: 42, coach: 'A1', berth: '14 LB', originCode: 'NDLS', destinationCode: 'PRYJ', status: 'CONFIRMED', fareInr: 2450, fineInr: 0, checked: false, enquiryText: 'What time will we reach Kanpur Central?' },
    { id: 'p-2', pnr: '2841920452', name: 'Ananya Verma', age: 29, coach: 'A1', berth: '18 UB', originCode: 'NDLS', destinationCode: 'CNB', status: 'CONFIRMED', fareInr: 1840, fineInr: 0, checked: false },
    { id: 'p-3', pnr: '2841920458', name: 'Vikramaditya Nair', age: 36, coach: 'B1', berth: '07 SL', originCode: 'NDLS', destinationCode: 'PRYJ', status: 'RAC', fareInr: 1680, fineInr: 0, checked: false, enquiryText: 'Can I get a full berth upgrade if vacant?' },
    { id: 'p-4', pnr: '2841920463', name: 'Priya Deshmukh', age: 31, coach: 'B1', berth: '22 MB', originCode: 'GZB', destinationCode: 'PRYJ', status: 'CONFIRMED', fareInr: 1620, fineInr: 0, checked: false },
    { id: 'p-5', pnr: '2841920471', name: 'Mohammed Arif', age: 54, coach: 'B1', berth: '31 LB', originCode: 'NDLS', destinationCode: 'CNB', status: 'WL', fareInr: 1290, fineInr: 440, checked: false },
    { id: 'p-6', pnr: 'NO-TICKET', name: 'Sandeep Yadav', age: 24, coach: 'B2', berth: 'STANDING', originCode: 'GZB', destinationCode: 'CNB', status: 'TICKETLESS', fareInr: 680, fineInr: 1180, checked: false },
    { id: 'p-7', pnr: '2841920488', name: 'Kavita Iyer', age: 47, coach: 'B2', berth: '09 LB', originCode: 'NDLS', destinationCode: 'PRYJ', status: 'CONFIRMED', fareInr: 1680, fineInr: 0, checked: false, enquiryText: 'Which platform does this train arrive at in Prayagraj?' },
    { id: 'p-8', pnr: '2841920492', name: 'Harpreet Singh', age: 33, coach: 'B2', berth: '44 UB', originCode: 'NDLS', destinationCode: 'GZB', status: 'RAC', fareInr: 790, fineInr: 0, checked: false },
    { id: 'p-9', pnr: '2841920504', name: 'Meera Krishnan', age: 61, coach: 'A1', berth: '03 LB', originCode: 'NDLS', destinationCode: 'PRYJ', status: 'CONFIRMED', fareInr: 2450, fineInr: 0, checked: false },
    { id: 'p-10', pnr: 'NO-TICKET', name: 'Deepak Mishra', age: 27, coach: 'SLR', berth: 'STANDING', originCode: 'NDLS', destinationCode: 'CNB', status: 'TICKETLESS', fareInr: 520, fineInr: 920, checked: false, enquiryText: 'I boarded in a rush from Platform 2, can I buy a ticket here?' },
  ];
}
