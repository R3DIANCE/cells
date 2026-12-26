# physics3

3D rigid bodies for [Blood](https://blood-lang.org/): stacks, joints, sensors, events, ray casts and
continuous collision. Part of [blood-physics](https://github.com/R3DIANCE/blood-physics), which has
the full description, the measurements and the 2D package. Based on
[Box3D](https://github.com/erincatto/box3d) by Erin Catto, whose project this is not part of.

![Shapes tumble down stairs while a ball on a chain swings through a wall](https://raw.githubusercontent.com/R3DIANCE/blood-physics/main/docs/3d.gif)

```sh
blood pkg add github:R3DIANCE/blood-physics@v0.1.0 --path physics3
blood pkg add github:R3DIANCE/blood-physics@v0.1.0 --path core --name physics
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

    // Hulls are made once and shared by as many shapes as you like.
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
