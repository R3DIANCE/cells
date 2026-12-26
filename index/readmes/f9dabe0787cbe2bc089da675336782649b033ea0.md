# physics3

3D rigid bodies for [Blood](https://blood-lang.org/): stacks, joints, sensors, events, ray casts and
continuous collision, terrain and characters. Part of [blood-physics](https://github.com/R3DIANCE/blood-physics), which has
the full description, the measurements and the 2D package. Based on
[Box3D](https://github.com/erincatto/box3d) by Erin Catto, whose project this is not part of.

![Shapes tumble down stairs while a ball on a chain swings through a wall](https://raw.githubusercontent.com/R3DIANCE/blood-physics/main/docs/3d.gif)

```sh
blood pkg add github:R3DIANCE/blood-physics@v0.4.1 --path physics3
blood pkg add github:R3DIANCE/blood-physics@v0.4.1 --path core --name physics
blood pkg add math
```

`physics` has the handles, filters and surfaces that 2D and 3D share, and `math` comes with Blood and
has the vectors. Your program names types of both.

```blood
fn at(x: f32, y: f32, z: f32) -> math.Vec3 { math.Vec3 { x: x, y: y, z: z } }

fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics3.World.new(physics3.WorldDef {})

    let ground = w.add_body(physics3.BodyDef { kind: .Static, pose: physics3.Pose { p: at(0.0, -0.5, 0.0) } })?
    let _ = w.add_shape(ground, physics3.box(20.0, 0.5, 20.0), physics3.ShapeDef {})?

    // Hulls are made once and shared by as many shapes as you like. Points that make no solid, or
    // one that is too flat, are refused with `.BadShape`.
    let gem = w.add_hull(physics3.Hull.new([
        at(0.0, 0.6, 0.0), at(0.0, -0.6, 0.0), at(0.4, 0.0, 0.0), at(-0.4, 0.0, 0.0), at(0.0, 0.0, 0.4), at(0.0, 0.0, -0.4),
    ])?)?
    let last = physics.BodyId.NONE
    for i in 0..5u64 {
        last = w.add_body(physics3.BodyDef { pose: physics3.Pose { p: at(0.0, 1.0 + 1.5 * i.to_f32(), 0.0) }, tag: i })?
        let _ = w.add_shape(last, .Hull(gem), physics3.ShapeDef { density: 1000.0 })?
    }

    for i in 0..600u64 {
        // The same time every step. A game loop calls this as often as real time has moved on.
        let _ = w.step(1.0 / 60.0)
        for id in w.events.fell_asleep {
            if w.body(id) is .Some(b) { std.sys.Stdio.write_out("step ${i}: gem ${b.tag} sleeps at ${b.pose.p.x} ${b.pose.p.z}\n")? }
        }
    }
    if w.ray_cast(at(0.0, 10.0, 0.0), at(0.0, -10.0, 0.0), physics.Lens {}) is .Some(h) {
        std.sys.Stdio.write_out("below the sky: ${h.point.y}, normal ${h.normal.y}\n")?
    }
}
```

## Joints

```blood
fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics3.World.new(physics3.WorldDef {})
    let frame = w.add_body(physics3.BodyDef { kind: .Static })?
    let door = w.add_body(physics3.BodyDef { pose: physics3.Pose { p: math.Vec3 { x: 0.5, y: 1.0, z: 0.0 } } })?
    let _ = w.add_shape(door, physics3.box(0.5, 1.0, 0.03), physics3.ShapeDef { density: 600.0 })?

    // A hinge turns about the z axis of its pose, so the pose is turned to make z point up.
    let up = physics3.facing_z(math.Vec3 { x: 0.0, y: 1.0, z: 0.0 })
    let hinge = w.add_joint(physics3.JointDef {
        limits: .Some(physics3.Limits { low: 0.0, high: 1.5707963 }),
        motor: .Some(physics3.Motor { speed: 1.0, max: 50.0 }),
        ..w.joint_at(frame, door, physics3.Pose { p: math.Vec3 { x: 0.0, y: 1.0, z: 0.0 }, q: up })
    })?
    for _ in 0..180u64 { let _ = w.step(1.0 / 60.0) }
    if w.joint(hinge) is .Some(j) { std.sys.Stdio.write_out("angle ${j.place}, holds ${j.force.y} N\n")? }
}
```

## Terrain and a character

```blood
fn at(x: f32, y: f32, z: f32) -> math.Vec3 { math.Vec3 { x: x, y: y, z: z } }

fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics3.World.new(physics3.WorldDef {})

    // 65 by 65 heights, a metre apart: a slope that gets steeper, and flat ground before it.
    let heights: Vec<f32> = []
    for row in 0..65u64 {
        for col in 0..65u64 {
            let x = col.to_f32() - 32.0
            heights.push(if x > 0.0 { 0.03 * x * x } else { 0.0 })
        }
    }
    let land = w.add_mesh(physics3.Mesh.from_heights(65, 65, 1.0, 1.0, heights)?)?
    let ground = w.add_body(physics3.BodyDef { kind: .Static, pose: physics3.Pose { p: at(-32.0, 0.0, -32.0) } })?
    let _ = w.add_shape(ground, .Mesh(land), physics3.ShapeDef {})?

    let ball = w.add_body(physics3.BodyDef { pose: physics3.Pose { p: at(12.0, 6.0, 3.0) } })?
    let _ = w.add_shape(ball, physics3.sphere(0.5), physics3.ShapeDef { surface: physics.Surface { rolling_resistance: 0.1 } })?

    // Feet at y = 1, 30 cm of radius, 1.8 m tall.
    let hero = physics3.Mover.new(at(-5.0, 1.0, 0.0), 0.3, 1.8, at(0.0, 1.0, 0.0))?
    for i in 0..600u64 {
        let _ = w.step(1.0 / 60.0)
        match hero.ground {
            // Walks in the direction of x, and with the ground if that moves.
            .Some(g) => { hero.velocity = at(4.0, 0.0, 0.0).plus(g.velocity) }
            .None => { hero.velocity.y -= 10.0 / 60.0 }
        }
        let _ = hero.go(w, 1.0 / 60.0)
        if i % 100 == 99 { std.sys.Stdio.write_out("hero at ${hero.at.x} ${hero.at.y}, on the ground: ${!(hero.ground is .None)}\n")? }
    }
    if w.body(ball) is .Some(b) { std.sys.Stdio.write_out("ball at ${b.pose.p.x} ${b.pose.p.y}\n")? }
}
```

The hero stops where the slope reaches 45 degrees, the steepest that a `Mover` walks on unless told
otherwise.

- **Meshes and height fields** (`Mesh.new`, `Mesh.from_heights`) are for shapes on static bodies.
  They are solid from the front only, the side from which the corners of a triangle run
  counterclockwise; for heights that is above. What gets behind the surface falls through.
- Bodies rest up to 5 mm above a mesh, and do not trip over the seams between its triangles.
- A body touches a mesh in up to four places. They are one contact for events, but
  `contacts_of` lists each.
- **A `Mover`** is not a body. Nothing in the world feels it; to push things away, go through
  `touches` and call `World.add_impulse_at`. It climbs steps up to `step`, stays on the ground when it
  walks down them, and rides on what it stands on if you add `ground.velocity` as above. To jump, give
  it a velocity upwards.
- **Wheels** are joints of kind `.Wheel`: suspension on a spring with limits, a motor, and `steer` to
  turn the axle.
