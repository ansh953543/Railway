export type CareerRole =
  | 'loco_pilot'
  | 'station_master'
  | 'guard'
  | 'tte'
  | 'ops_manager';

export type LocomotiveModel = 'WAP-7' | 'WDP-4D' | 'WAG-9' | 'VB-200';

export type CoachStyle = 'LHB_RAJDHANI' | 'LHB_SHATABDI' | 'ICF_BLUE' | 'VANDE_BHARAT' | 'FREIGHT';

export type WeatherMode = 'clear' | 'rain' | 'fog' | 'storm';

export type SignalAspect = 'red' | 'yellow' | 'double_yellow' | 'green';

export type TrackLine = 'UP_MAIN' | 'DN_MAIN' | 'UP_LOOP' | 'DN_LOOP';

export type CameraMode =
  | 'cab'
  | 'chase'
  | 'guard'
  | 'platform'
  | 'control_room'
  | 'aerial';

export type TrainStatus =
  | 'ON_TIME'
  | 'RUNNING'
  | 'APPROACHING'
  | 'AT_PLATFORM'
  | 'WAITING_GUARD'
  | 'HELD_AT_SIGNAL'
  | 'DELAYED'
  | 'EMERGENCY_STOP'
  | 'TERMINATED';

export type TicketStatus =
  | 'CONFIRMED'
  | 'RAC'
  | 'WL'
  | 'TICKETLESS'
  | 'VERIFIED'
  | 'FINED';

export interface PlatformDef {
  id: string;
  stationId: string;
  number: number;
  label: string;
  trackLine: TrackLine;
  xCenter: number;
  width: number;
  zStart: number;
  zEnd: number;
  side: 'west' | 'east';
}

export interface StationDef {
  id: string;
  code: string;
  name: string;
  hindiName: string;
  zCenter: number;
  zStart: number;
  zEnd: number;
  isMajor: boolean;
  isTerminus: boolean;
  hasLocoShed: boolean;
  hasYard: boolean;
  platforms: PlatformDef[];
}

export interface SpeedZone {
  id: string;
  label: string;
  zStart: number;
  zEnd: number;
  maxKmh: number;
}

export interface SignalState {
  id: string;
  name: string;
  trackLine: 'UP_MAIN' | 'DN_MAIN';
  direction: 1 | -1;
  z: number;
  blockEndZ: number;
  stationId?: string;
  autoAspect: SignalAspect;
  manualOverride: 'auto' | 'hold_red' | 'force_green';
  aspect: SignalAspect;
  occupiedByTrainId: string | null;
}

export interface TimetableStop {
  stationId: string;
  stationCode: string;
  platformNumber: number;
  scheduledArrivalMin: number;
  scheduledDepartureMin: number;
  dwellSeconds: number;
  actualArrivalMin?: number;
  actualDepartureMin?: number;
  departed: boolean;
}

export interface GuardChecklist {
  brakesTested: boolean;
  doorsClosed: boolean;
  tailLampLit: boolean;
  lineClearConfirmed: boolean;
  boardingComplete: boolean;
}

export interface TrainEntity {
  id: string;
  number: string;
  name: string;
  origin: string;
  destination: string;
  locoModel: LocomotiveModel;
  coachStyle: CoachStyle;
  coachCount: number;
  coachLabels: string[];
  isFreight: boolean;
  priority: 'EXPRESS' | 'SUPERFAST' | 'PASSENGER' | 'FREIGHT';

  // Position & movement
  trackLine: TrackLine;
  direction: 1 | -1; // +1 = Eastbound (NDLS -> PRYJ), -1 = Westbound (PRYJ -> NDLS)
  z: number; // Front locomotive position along corridor (0..4800)
  lengthM: number;
  speedMps: number;
  maxSpeedKmh: number;
  currentSpeedLimitKmh: number;

  // Controls
  throttleNotch: number; // 0..8
  brakePercent: number; // 0..100
  emergencyBrake: boolean;
  reverser: 1 | 0 | -1;
  headlightOn: boolean;
  wipersOn: boolean;
  pantographUp: boolean;
  sanderOn: boolean;
  doorsOpen: boolean;
  hornActive: boolean;

  // Operations
  isPlayerControlled: boolean;
  status: TrainStatus;
  delayMinutes: number;
  assignedPlatform: number;
  currentStationId: string | null;
  nextStopIndex: number;
  dwellRemainingSec: number;
  guardReady: boolean;
  guardChecklist: GuardChecklist;
  passengersOnboard: number;
  passengerCapacity: number;
  timetable: TimetableStop[];

  // Signal interaction
  nextSignalId: string | null;
  nextSignalAspect: SignalAspect;
  nextSignalDistanceM: number;
  spadCount: number;
  heldByControl: boolean;
  score: number;
}

export interface StationCrowdState {
  stationId: string;
  waitingPassengers: number;
  boardingNow: number;
  alightingNow: number;
  lastAnnouncement: string;
  lastAnnouncementTime: number;
}

export interface PassengerRecord {
  id: string;
  pnr: string;
  name: string;
  age: number;
  coach: string;
  berth: string;
  originCode: string;
  destinationCode: string;
  status: TicketStatus;
  fareInr: number;
  fineInr: number;
  checked: boolean;
  enquiryText?: string;
  enquiryReply?: string;
  enquiryAnswered?: boolean;
}

export interface RadioMessage {
  id: string;
  senderName: string;
  senderRole: CareerRole | 'SYSTEM';
  channel: string;
  text: string;
  timestampSimMin: number;
  timestampReal: number;
  isRemote?: boolean;
}

export interface AnnouncementEvent {
  id: string;
  stationId: string;
  stationCode: string;
  text: string;
  hindiText?: string;
  timestampReal: number;
}

export interface PlayerPresence {
  id: string;
  name: string;
  role: CareerRole;
  stationId: string;
  trainId: string;
  lastSeen: number;
}

export interface SimulationSnapshot {
  simTimeMinutes: number; // 0..1440 (e.g. 510 = 08:30)
  timeScale: number;
  paused: boolean;
  weather: WeatherMode;
  globalHold: boolean;
  stations: StationCrowdState[];
  signals: SignalState[];
  trains: TrainEntity[];
  radioLog: RadioMessage[];
  announcements: AnnouncementEvent[];
  conflictWarnings: string[];
  tteRecords: PassengerRecord[];
  tteRevenueInr: number;
  tteInspectedCount: number;
  activeTrainId: string;
  activeStationId: string;
}

export type NetworkClientMessage =
  | { type: 'join'; roomId: string; player: Omit<PlayerPresence, 'lastSeen'> }
  | { type: 'presence'; player: Partial<Pick<PlayerPresence, 'role' | 'stationId' | 'trainId'>> }
  | { type: 'chat'; text: string; channel: string; timestampSimMin?: number }
  | { type: 'signal_override'; signalId: string; override: 'auto' | 'hold_red' | 'force_green' }
  | { type: 'platform_assign'; trainId: string; stationId: string; platformNumber: number }
  | { type: 'announcement'; stationId: string; text: string }
  | { type: 'train_control'; trainId: string; throttleNotch?: number; brakePercent?: number; emergencyBrake?: boolean; guardReady?: boolean; heldByControl?: boolean; reverser?: 1 | 0 | -1; headlightOn?: boolean; wipersOn?: boolean; pantographUp?: boolean; sanderOn?: boolean; doorsOpen?: boolean }
  | { type: 'train_sync'; trainId: string; z: number; speedMps: number; throttleNotch: number; brakePercent: number; doorsOpen: boolean; pantographUp: boolean; trackLine: TrackLine }
  | { type: 'guard_checklist'; trainId: string; patch: Partial<GuardChecklist> }
  | { type: 'tte_action'; passengerId: string; action: 'verify' | 'fine' | 'upgrade' }
  | { type: 'tte_enquiry'; passengerId: string }
  | { type: 'loco_model'; trainId: string; model: LocomotiveModel }
  | { type: 'time_scale'; timeScale: number }
  | { type: 'set_sim_time'; simTimeMinutes: number }
  | { type: 'weather'; weather: WeatherMode }
  | { type: 'global_hold'; hold: boolean };

export type NetworkServerMessage =
  | { type: 'welcome'; selfId: string; roomId: string; players: PlayerPresence[]; recentChat: RadioMessage[]; signalOverrides: Record<string, 'auto' | 'hold_red' | 'force_green'>; weather: WeatherMode; globalHold: boolean; snapshot: SimulationSnapshot }
  | { type: 'snapshot'; snapshot: SimulationSnapshot; serverTime: number }
  | { type: 'action_denied'; action: string; reason: string }
  | { type: 'players'; players: PlayerPresence[] }
  | { type: 'chat'; message: RadioMessage }
  | { type: 'signal_override'; signalId: string; override: 'auto' | 'hold_red' | 'force_green'; actor: string }
  | { type: 'platform_assign'; trainId: string; stationId: string; platformNumber: number; actor: string }
  | { type: 'announcement'; event: AnnouncementEvent; actor: string }
  | { type: 'train_control'; trainId: string; patch: Partial<{ throttleNotch: number; brakePercent: number; emergencyBrake: boolean; guardReady: boolean; heldByControl: boolean; reverser: 1 | 0 | -1; headlightOn: boolean; wipersOn: boolean; pantographUp: boolean; sanderOn: boolean; doorsOpen: boolean }>; actor: string }
  | { type: 'train_sync'; trainId: string; patch: { z: number; speedMps: number; throttleNotch: number; brakePercent: number; doorsOpen: boolean; pantographUp: boolean; trackLine: TrackLine }; actor: string }
  | { type: 'weather'; weather: WeatherMode; actor: string }
  | { type: 'global_hold'; hold: boolean; actor: string };
