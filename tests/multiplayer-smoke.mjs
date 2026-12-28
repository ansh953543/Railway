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
  const welcome = waitForMessage(socket, (message) => message.type === 'welcome', 'first client welcome');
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
let second;
let third;
try {
  second = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    second.once('open', resolve);
    second.once('error', reject);
  });

  const welcomeSecond = waitForMessage(second, (message) => message.type === 'welcome', 'second client welcome');
  const twoPlayers = waitForMessage(first, (message) => message.type === 'players' && message.players.length === 2, 'two-player presence update');
  second.send(JSON.stringify({
    type: 'join',
    roomId: 'CI-MULTIPLAYER',
    player: { id: 'pending', name: 'CI Station Master', role: 'station_master', stationId: 'ndls', trainId: 't-12951' },
  }));
  await Promise.all([welcomeSecond, twoPlayers]);

  third = await connectClient('CI Operations Manager', 'ops_manager');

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

  const hold = waitForMessage(second, (message) => message.type === 'global_hold' && message.hold === true, 'Operations Manager global hold broadcast');
  third.send(JSON.stringify({ type: 'global_hold', hold: true }));
  await hold;

  assert.equal(first.readyState, WebSocket.OPEN);
  assert.equal(second.readyState, WebSocket.OPEN);
  assert.equal(third.readyState, WebSocket.OPEN);
  process.stdout.write('Multiplayer WebSocket smoke test passed: role permissions, chat, server-authoritative train controls, signals, weather and global hold.\\n');
} finally {
  first.close();
  second?.close();
  third?.close();
}
