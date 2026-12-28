import assert from 'node:assert/strict';
import WebSocket from 'ws';

const endpoint = process.argv[2] || 'ws://127.0.0.1:4173/ws';

function waitForMessage(socket, predicate, label = 'expected message', timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error('Timed out waiting for ' + label));
    }, timeoutMs);
    const onMessage = (raw) => {
      let message;
      try {
        message = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!predicate(message)) return;
      clearTimeout(timer);
      socket.off('message', onMessage);
      resolve(message);
    };
    socket.on('message', onMessage);
  });
}

async function connectClient(name, role) {
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  const welcome = waitForMessage(socket, (message) => message.type === 'welcome', name + ' welcome');
  socket.send(JSON.stringify({
    type: 'join',
    roomId: 'CI-MULTIPLAYER',
    player: { id: 'pending', name, role, stationId: 'ndls', trainId: 't-12951' },
  }));
  const initialState = await welcome;
  assert.ok(initialState.snapshot?.trains?.length >= 6, 'Welcome must include the authoritative room snapshot');
  return socket;
}

const first = await connectClient('CI Loco Pilot', 'loco_pilot');
const clients = [first];
try {
  const twoPlayers = waitForMessage(first, (message) => message.type === 'players' && message.players.length === 2, 'two-player presence update');
  const second = await connectClient('CI Station Master', 'station_master');
  clients.push(second);
  await twoPlayers;

  const third = await connectClient('CI Operations Manager', 'ops_manager');
  clients.push(third);
  const guard = await connectClient('CI Guard', 'guard');
  clients.push(guard);
  const tte = await connectClient('CI TTE', 'tte');
  clients.push(tte);

  const chat = waitForMessage(second, (message) => message.type === 'chat' && message.message.text === 'multiplayer smoke test', 'chat broadcast');
  first.send(JSON.stringify({ type: 'chat', text: 'multiplayer smoke test', channel: 'CORRIDOR', timestampSimMin: 510 }));
  await chat;

  const deniedWeather = waitForMessage(first, (message) => message.type === 'action_denied' && message.action === 'weather', 'Loco Pilot weather permission denial');
  first.send(JSON.stringify({ type: 'weather', weather: 'rain' }));
  await deniedWeather;

  const deniedControl = waitForMessage(second, (message) => message.type === 'action_denied' && message.action === 'train_control', 'Station Master train-control permission denial');
  second.send(JSON.stringify({ type: 'train_control', trainId: 't-12951', throttleNotch: 7 }));
  await deniedControl;

  const signal = waitForMessage(first, (message) => message.type === 'signal_override' && message.signalId === 'SIG-U1', 'Station Master signal command');
  second.send(JSON.stringify({ type: 'signal_override', signalId: 'SIG-U1', override: 'hold_red' }));
  await signal;

  const platform = waitForMessage(first, (message) => message.type === 'platform_assign' && message.trainId === 't-12951', 'Station Master platform assignment');
  second.send(JSON.stringify({ type: 'platform_assign', trainId: 't-12951', stationId: 'ndls', platformNumber: 2 }));
  await platform;

  const announcement = waitForMessage(first, (message) => message.type === 'announcement' && message.event.text === 'CI platform announcement', 'Station Master announcement');
  second.send(JSON.stringify({ type: 'announcement', stationId: 'ndls', text: 'CI platform announcement' }));
  await announcement;

  const checklist = waitForMessage(
    second,
    (message) => message.type === 'snapshot' && message.snapshot.trains.some((train) =>
      train.id === 't-12951' &&
      train.guardChecklist.brakesTested &&
      train.guardChecklist.doorsClosed &&
      train.guardChecklist.tailLampLit &&
      train.guardChecklist.lineClearConfirmed &&
      train.guardChecklist.boardingComplete
    ),
    'Guard checklist snapshot'
  );
  guard.send(JSON.stringify({
    type: 'guard_checklist',
    trainId: 't-12951',
    patch: {
      brakesTested: true,
      doorsClosed: true,
      tailLampLit: true,
      lineClearConfirmed: true,
      boardingComplete: true,
    },
  }));
  await checklist;

  const dispatched = waitForMessage(
    second,
    (message) => message.type === 'snapshot' && message.snapshot.trains.some((train) =>
      train.id === 't-12951' && train.guardReady && !train.doorsOpen
    ),
    'Guard dispatch confirmation'
  );
  guard.send(JSON.stringify({ type: 'train_control', trainId: 't-12951', guardReady: true }));
  await dispatched;

  const deniedTte = waitForMessage(first, (message) => message.type === 'action_denied' && message.action === 'tte_action', 'Loco Pilot TTE permission denial');
  first.send(JSON.stringify({ type: 'tte_action', passengerId: 'p-6', action: 'fine' }));
  await deniedTte;

  const tteResult = waitForMessage(
    second,
    (message) => message.type === 'snapshot' &&
      message.snapshot.tteRecords.some((record) => record.id === 'p-6' && record.status === 'FINED') &&
      message.snapshot.tteRevenueInr > 0,
    'TTE ticket inspection snapshot'
  );
  tte.send(JSON.stringify({ type: 'tte_action', passengerId: 'p-6', action: 'fine' }));
  await tteResult;

  const authoritativeState = waitForMessage(
    second,
    (message) => message.type === 'snapshot' &&
      message.snapshot.trains.some((train) => train.id === 't-12951' && train.throttleNotch === 3),
    'authoritative train control snapshot'
  );
  first.send(JSON.stringify({
    type: 'train_control',
    trainId: 't-12951',
    throttleNotch: 3,
    brakePercent: 0,
    emergencyBrake: false,
  }));
  await authoritativeState;

  const weather = waitForMessage(second, (message) => message.type === 'weather' && message.weather === 'rain', 'Operations Manager weather broadcast');
  third.send(JSON.stringify({ type: 'weather', weather: 'rain' }));
  await weather;

  const timeScale = waitForMessage(
    second,
    (message) => message.type === 'snapshot' && message.snapshot.timeScale === 2.5,
    'Operations Manager time-scale snapshot'
  );
  third.send(JSON.stringify({ type: 'time_scale', timeScale: 2.5 }));
  await timeScale;

  const hold = waitForMessage(second, (message) => message.type === 'global_hold' && message.hold === true, 'Operations Manager global hold broadcast');
  third.send(JSON.stringify({ type: 'global_hold', hold: true }));
  await hold;

  assert.ok(clients.every((socket) => socket.readyState === WebSocket.OPEN));
  process.stdout.write('Multiplayer integration passed: all five careers, role permissions, shared train physics, signals, platforms, announcements, passenger records, weather and operations controls.\\n');
} finally {
  clients.forEach((socket) => socket.close());
}
