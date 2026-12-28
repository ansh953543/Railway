import test from 'node:test';
import assert from 'node:assert/strict';
import { RailwaySimulation } from '../src/simulation/RailwaySimulation';

test('Guard cannot dispatch until every checklist item is complete', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;

  assert.equal(sim.dispatchFromGuard(train.id), false);
  assert.equal(train.guardReady, false);
  assert.equal(train.guardChecklist.doorsClosed, false);

  sim.updateGuardChecklist(train.id, {
    brakesTested: true,
    doorsClosed: true,
    tailLampLit: true,
    lineClearConfirmed: true,
    boardingComplete: true,
  });

  assert.equal(train.doorsOpen, false);
  assert.equal(sim.dispatchFromGuard(train.id), true);
  assert.equal(train.guardReady, true);
  assert.equal(train.status, 'AT_PLATFORM');
});

test('TTE fine action cannot credit the same passenger twice', () => {
  const sim = new RailwaySimulation();

  sim.inspectPassenger('p-6', 'fine');
  const firstRevenue = sim.tteRevenueInr;
  assert.ok(firstRevenue > 0);
  assert.equal(sim.tteInspectedCount, 1);

  sim.inspectPassenger('p-6', 'fine');
  assert.equal(sim.tteRevenueInr, firstRevenue);
  assert.equal(sim.tteInspectedCount, 1);
});

test('TTE upgrade action cannot credit the same upgrade twice', () => {
  const sim = new RailwaySimulation();

  sim.inspectPassenger('p-3', 'upgrade');
  const firstRevenue = sim.tteRevenueInr;
  assert.equal(sim.tteRecords.find((item) => item.id === 'p-3')?.status, 'CONFIRMED');

  sim.inspectPassenger('p-3', 'upgrade');
  assert.equal(sim.tteRevenueInr, firstRevenue);
});

test('manual signal hold remains red', () => {
  const sim = new RailwaySimulation();
  const signal = sim.signals[0];

  sim.setSignalOverride(signal.id, 'hold_red');
  assert.equal(signal.aspect, 'red');
});

test('global emergency hold forces every signal to red', () => {
  const sim = new RailwaySimulation();
  sim.globalHold = true;
  sim.step(1 / 60);

  assert.ok(sim.signals.length > 0);
  assert.ok(sim.signals.every((signal) => signal.aspect === 'red'));
});

test('simulation keeps train positions and speeds finite during a sustained run', () => {
  const sim = new RailwaySimulation();

  for (let frame = 0; frame < 1200; frame += 1) {
    sim.step(0.05);
  }

  for (const train of sim.trains) {
    assert.ok(Number.isFinite(train.z), `Train ${train.number} has a non-finite position`);
    assert.ok(Number.isFinite(train.speedMps), `Train ${train.number} has a non-finite speed`);
  }
});

test('signal cannot be forced green when its protected block is occupied', () => {
  const sim = new RailwaySimulation();
  const occupiedSignal = sim.signals.find((signal) => signal.occupiedByTrainId !== null);

  assert.ok(occupiedSignal, 'Expected an initially occupied signal block');
  assert.equal(sim.setSignalOverride(occupiedSignal.id, 'force_green'), false);
  assert.equal(occupiedSignal.aspect, 'red');
});

test('a forced-green signal returns to automatic protection when its block becomes occupied', () => {
  const sim = new RailwaySimulation();
  const clearSignal = sim.signals.find((signal) => signal.autoAspect === 'green' && !signal.occupiedByTrainId);
  assert.ok(clearSignal, 'Expected a clear signal for the initial override');

  assert.equal(sim.setSignalOverride(clearSignal.id, 'force_green'), true);
  assert.equal(clearSignal.aspect, 'green');

  const train = sim.trains[0];
  train.trackLine = clearSignal.trackLine;
  train.direction = clearSignal.trackLine === 'UP_MAIN' ? 1 : -1;
  train.z = (clearSignal.z + clearSignal.blockEndZ) / 2;
  train.speedMps = 0;
  train.throttleNotch = 0;
  train.isPlayerControlled = true;

  sim.step(0.05);
  assert.equal(clearSignal.autoAspect, 'red');
  assert.equal(clearSignal.manualOverride, 'auto');
  assert.equal(clearSignal.aspect, 'red');
});

test('AI train applies an early braking curve before a red signal', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;
  const signal = sim.signals.find((item) => item.id === 'SIG-U2')!;

  train.trackLine = 'UP_MAIN';
  train.direction = 1;
  train.z = 450;
  train.speedMps = 25;
  train.throttleNotch = 7;
  train.brakePercent = 0;
  train.doorsOpen = false;
  train.isPlayerControlled = false;
  train.guardReady = true;

  assert.equal(sim.setSignalOverride(signal.id, 'hold_red'), true);
  sim.step(0.05);

  assert.equal(train.throttleNotch, 0);
  assert.ok(train.brakePercent > 0, 'AI should begin braking before reaching the red signal');
});

test('AI train stops before a red signal instead of passing it at speed', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;
  const signal = sim.signals.find((item) => item.id === 'SIG-U2')!;

  train.trackLine = 'UP_MAIN';
  train.direction = 1;
  train.z = 500;
  train.speedMps = 20;
  train.throttleNotch = 4;
  train.brakePercent = 0;
  train.doorsOpen = false;
  train.isPlayerControlled = false;
  train.guardReady = true;
  train.nextStopIndex = 1;

  assert.equal(sim.setSignalOverride(signal.id, 'hold_red'), true);
  for (let frame = 0; frame < 2500; frame += 1) {
    sim.step(0.05);
  }

  assert.ok(train.z < signal.z - 4, `AI train passed red signal: z=${train.z.toFixed(1)}, speed=${train.speedMps.toFixed(2)}, status=${train.status}, next=${train.nextSignalId}, nextAspect=${train.nextSignalAspect}, signalAspect=${signal.aspect}, override=${signal.manualOverride}`);
  assert.ok(Math.abs(train.speedMps) < 0.6, 'AI train must come to a stop');
  assert.equal(train.status, 'HELD_AT_SIGNAL');
});

test('passenger boarding reduces the station queue and increases train occupancy', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;
  const crowd = sim.stations.find((item) => item.stationId === 'ndls')!;

  train.z = 552;
  train.speedMps = 0;
  train.throttleNotch = 0;
  train.brakePercent = 25;
  train.doorsOpen = true;
  train.isPlayerControlled = true;
  train.passengersOnboard = 0;
  crowd.waitingPassengers = 100;

  for (let frame = 0; frame < 100; frame += 1) sim.step(0.05);

  assert.ok(train.passengersOnboard > 0, 'Passengers should board the stopped train');
  assert.ok(crowd.waitingPassengers < 100, 'Boarding should reduce the station queue');
});

test('passenger alighting reduces train occupancy', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;
  const crowd = sim.stations.find((item) => item.stationId === 'ndls')!;

  train.z = 552;
  train.speedMps = 0;
  train.throttleNotch = 0;
  train.brakePercent = 25;
  train.doorsOpen = true;
  train.isPlayerControlled = true;
  train.passengersOnboard = 100;
  crowd.waitingPassengers = 0;

  for (let frame = 0; frame < 100; frame += 1) sim.step(0.05);

  assert.ok(train.passengersOnboard < 100, 'Passengers should alight from the stopped train');
  assert.ok(crowd.alightingNow > 0, 'Station should show active alighting flow');
});

test('AI train waits for its scheduled departure after completing dwell', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12418')!;
  const stop = train.timetable[train.nextStopIndex];

  train.z = 3018;
  train.speedMps = 0;
  train.throttleNotch = 0;
  train.brakePercent = 45;
  train.doorsOpen = true;
  train.isPlayerControlled = false;
  train.dwellRemainingSec = 0;
  stop.actualArrivalMin = 510;
  stop.departed = false;
  sim.simTimeMinutes = 510;

  for (let frame = 0; frame < 200; frame += 1) sim.step(0.05);

  assert.equal(stop.departed, false, 'Train must not leave before its scheduled departure');
  assert.equal(train.doorsOpen, true, 'Doors should remain open while waiting for the timetable');

  sim.simTimeMinutes = stop.scheduledDepartureMin;
  sim.step(0.05);
  assert.equal(stop.departed, true, 'Train should depart once dwell and timetable conditions are satisfied');
  assert.equal(train.doorsOpen, false);
});

test('player-driven train records timetable arrival and departure', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;
  const stop = train.timetable[0];

  train.z = 552;
  train.speedMps = 0;
  train.throttleNotch = 0;
  train.brakePercent = 45;
  train.doorsOpen = true;
  train.guardReady = true;
  train.isPlayerControlled = true;
  stop.actualArrivalMin = undefined;
  stop.actualDepartureMin = undefined;
  stop.departed = false;
  sim.simTimeMinutes = 510;

  sim.step(0.05);
  assert.ok(Math.abs((stop.actualArrivalMin ?? 0) - 510) < 0.01);

  train.doorsOpen = false;
  train.brakePercent = 0;
  train.throttleNotch = 3;
  for (let frame = 0; frame < 40; frame += 1) sim.step(0.05);

  assert.equal(stop.departed, true);
  assert.ok((stop.actualDepartureMin ?? 0) >= 510);
  assert.equal(train.nextStopIndex, 1);
});

test('player train cannot depart a station before Guard readiness is confirmed', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;

  train.z = 552;
  train.currentStationId = 'ndls';
  train.isPlayerControlled = true;
  train.guardReady = false;
  train.doorsOpen = false;
  train.throttleNotch = 8;
  train.brakePercent = 0;
  train.speedMps = 0;

  for (let frame = 0; frame < 20; frame += 1) sim.step(0.05);
  assert.equal(train.speedMps, 0, 'Train must remain stopped until Guard readiness');

  train.guardReady = true;
  train.brakePercent = 0;
  train.throttleNotch = 8;
  for (let frame = 0; frame < 20; frame += 1) sim.step(0.05);
  assert.ok(train.speedMps > 0, 'Train may move after Guard readiness is confirmed');
});

test('Guard cannot dispatch a train that is stopped away from its scheduled platform', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;

  sim.updateGuardChecklist(train.id, {
    brakesTested: true,
    doorsClosed: true,
    tailLampLit: true,
    lineClearConfirmed: true,
    boardingComplete: true,
  });
  train.z = 620;
  train.speedMps = 0;
  train.doorsOpen = false;

  assert.equal(sim.dispatchFromGuard(train.id), false);
  assert.equal(train.guardReady, false);
});

test('AI train resets timetable records when it loops to the corridor origin', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-22436')!;

  train.isPlayerControlled = false;
  train.z = 99999;
  train.speedMps = 10;
  train.guardReady = true;
  train.nextStopIndex = train.timetable.length - 1;
  train.dwellRemainingSec = 4;
  train.currentStationId = 'pryj';
  train.doorsOpen = true;
  train.timetable.forEach((stop) => {
    stop.departed = true;
    stop.actualArrivalMin = 500;
    stop.actualDepartureMin = 501;
  });

  sim.step(0.05);

  assert.equal(train.z, 260);
  assert.equal(train.nextStopIndex, 0);
  assert.equal(train.dwellRemainingSec, 0);
  assert.equal(train.currentStationId, null);
  assert.ok(train.timetable.every((stop) =>
    !stop.departed && stop.actualArrivalMin === undefined && stop.actualDepartureMin === undefined
  ));
});

test('player arrival updates the train delay against its scheduled arrival', () => {
  const sim = new RailwaySimulation();
  const train = sim.trains.find((item) => item.id === 't-12951')!;
  const stop = train.timetable[0];

  train.z = 552;
  train.speedMps = 0;
  train.doorsOpen = true;
  train.isPlayerControlled = true;
  train.guardReady = true;
  stop.actualArrivalMin = undefined;
  sim.simTimeMinutes = 510;

  sim.step(0.05);
  assert.ok(train.delayMinutes >= 4.9, 'Five minutes late should be reflected in the train delay');
});
