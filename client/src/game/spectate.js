// Who the camera should follow after pressing Tab. Pure, so it can be unit tested.
//   racing  → Tab does nothing (returns `current` unchanged): you always see your own bean
//   out     → eliminated / joined mid-round: cycle through the remaining players
//   qualified → still controls their bean on the finish platform: cycle through the
//               other players and then back to their own bean (null)
export function spectateRole({ spectator, eliminated, alive, qualified }) {
  if (spectator || eliminated || !alive) return 'out';
  if (qualified) return 'qualified';
  return 'racing';
}

export function nextSpectateTarget({ role, ids, current }) {
  if (role === 'racing') return current;
  if (ids.length === 0) return null;
  const cycle = role === 'qualified' ? [null, ...ids] : ids;
  const i = cycle.indexOf(current ?? null);
  return cycle[(i + 1) % cycle.length];
}
