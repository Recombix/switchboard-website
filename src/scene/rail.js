// The path of the stool. The three bays all face one point behind the robot, so a turn of the robot round that point
// puts it square in front of any bay. The rules of the robot work in the robot's own frame, which is the room when the
// stool is in front of the AGENTS bay; this file changes points between that frame and the room. It has no drawing code.
// No rail is drawn: the floor is under the bottom of the picture in every window shape.

/**
 * @param {{bays: {name: string, p: number[], ry: number}[], robot: {seat: number[]}}} layout
 */
export function createRail(layout) {
  const centre = layout.bays.find(b => b.ry === 0), sides = layout.bays.filter(b => b.ry !== 0)
  if (!centre) throw new Error('rail: no bay faces the robot')
  const cx = centre.p[0]
  // a side bay faces a point on the line through the middle of the centre bay
  const meet = b => b.p[2] - (b.p[0] - cx) / Math.tan(b.ry)
  const pz = sides.length ? meet(sides[0]) : layout.robot.seat[2] + 1
  for (const b of sides) if (Math.abs(meet(b) - pz) > 1e-6) throw new Error('rail: the side bays do not face one point')
  // a turn round the pivot; no turn gives the point itself back, with no arithmetic
  const turn = (p, a) => {
    if (!a) return p
    const c = Math.cos(a), s = Math.sin(a), x = p[0] - cx, z = p[2] - pz
    return [cx + x * c + z * s, p[1], pz - x * s + z * c]
  }
  return {
    /** The point that every bay faces. */
    pivot: [cx, 0, pz],
    /** How far the seat is from the pivot. */
    radius: pz - layout.robot.seat[2],
    /** The angle of the stool in front of each bay: 0 at the centre, below 0 to the left. */
    stations: new Map(layout.bays.map(b => [b.name, b.ry ? -b.ry : 0])),
    /** A point of the room, in the frame of a robot whose stool is at this angle. */
    toRobot: (angle, p) => turn(p, angle),
    /** A point of the robot's frame, in the room. */
    toRoom: (angle, p) => turn(p, -angle),
    /** The turn of the robot's frame in the room, as a quaternion [x, y, z, w]. */
    quat: angle => angle ? [0, Math.sin(-angle / 2), 0, Math.cos(angle / 2)] : [0, 0, 0, 1],
  }
}
