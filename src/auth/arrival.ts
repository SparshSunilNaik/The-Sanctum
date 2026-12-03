import { player, setPose } from '../controls/player';
import { fadeCut, flyTo } from '../controls/navigation';
import { findPath, pathLength } from '../world/pathfinding';
import { ARRIVAL_POSE, ENTRANCE_POSE, FRONT_DOOR, type Pose } from '../world/layout';
import { homePose } from '../state/location';
import { useSession } from '../state/session';
import { prefersReducedMotion } from '../state/motion';
import { frontDoor } from '../scene/FrontDoor';

/** Put the camera on the doorstep, door shut. */
export function waitAtDoor() {
  setPose(ENTRANCE_POSE);
  player.mode = 'walk';
  player.dirty = false;
  frontDoor.target = 0;
  frontDoor.open = 0;
}

/** Beyond this, the walk from the front door to the last place is a fade, not a flight. */
const MAX_HOME_FLIGHT = 14;

function goOnFrom(arrival: Pose, home: Pose) {
  const path = findPath({ x: arrival.x, z: arrival.z }, { x: home.x, z: home.z });
  const near = Math.hypot(home.x - arrival.x, home.z - arrival.z) < 0.5;
  if (near) return;
  if (path && pathLength({ x: arrival.x, z: arrival.z }, path) <= MAX_HOME_FLIGHT) flyTo(home);
  else void fadeCut(home);
}

/**
 * The way in: the door swings open, the camera crosses the threshold, the
 * door closes behind, and the house picks up where it was left.
 */
export function arrive(onInside: () => void) {
  const home = homePose();
  const done = () => {
    useSession.getState().set({ entered: true });
    onInside();
  };

  if (prefersReducedMotion()) {
    // No swing, no flight: a quiet fade straight to the last place.
    void fadeCut(home, done);
    return;
  }

  frontDoor.target = 1;
  window.setTimeout(() => {
    flyTo(
      ARRIVAL_POSE,
      () => {
        frontDoor.target = 0;
        done();
        goOnFrom(ARRIVAL_POSE, home);
      },
      [
        { x: FRONT_DOOR.x + 0.1, z: FRONT_DOOR.z + 1.6 },
        { x: FRONT_DOOR.x, z: FRONT_DOOR.z - 0.3 },
      ],
    );
  }, 750);
}
