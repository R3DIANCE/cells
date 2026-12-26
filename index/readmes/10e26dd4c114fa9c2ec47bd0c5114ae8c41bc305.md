# physics2

2D rigid bodies for [Blood](https://blood-lang.org/): stacks, joints, sensors, events, ray casts and
continuous collision. Part of [blood-physics](https://github.com/R3DIANCE/blood-physics), which has
the full description, the measurements and the 3D package. Based on
[Box2D](https://github.com/erincatto/box2d) by Erin Catto, whose project this is not part of.

![Shapes rain on a hinged bridge, a pyramid and a driven wheel](https://raw.githubusercontent.com/R3DIANCE/blood-physics/main/docs/2d.gif)

```sh
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path physics2
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path core --name physics
blood pkg add math
```

`physics` has the handles, filters and surfaces that 2D and 3D share, and `math` comes with Blood and
has the vectors. Your program names types of both.

```blood
fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics2.World.new(physics2.WorldDef {})

    let ground = w.add_body(physics2.BodyDef { kind: .Static })?
    let _ = w.add_shape(ground, physics2.segment(math.Vec2 { x: -50.0, y: 0.0 }, math.Vec2 { x: 50.0, y: 0.0 }), physics2.ShapeDef {})?

    let ball = w.add_body(physics2.BodyDef { pose: physics2.Pose { p: math.Vec2 { x: 0.0, y: 5.0 } } })?
    let bouncy = physics.Surface { restitution: 0.5 }
    let _ = w.add_shape(ball, physics2.circle(0.5), physics2.ShapeDef { surface: bouncy, hit_events: true })?

    for i in 0..180u64 {
        // The same time every step. A game loop calls this as often as real time has moved on.
        let _ = w.step(1.0 / 60.0)
        for hit in w.events.hits { std.sys.Stdio.write_out("step ${i}: hit at ${hit.speed} m/s\n")? }
    }
    if w.body(ball) is .Some(b) { std.sys.Stdio.write_out("height ${b.pose.p.y}, awake ${b.is_awake}\n")? }
}
```

## Joints and questions

```blood
fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics2.World.new(physics2.WorldDef {})
    let frame = w.add_body(physics2.BodyDef { kind: .Static })?

    // A door that a motor turns by a quarter and holds there.
    let door = w.add_body(physics2.BodyDef { pose: physics2.Pose { p: math.Vec2 { x: 1.0, y: 0.0 } } })?
    let _ = w.add_shape(door, physics2.box(1.0, 0.05), physics2.ShapeDef {})?
    let hinge = w.add_joint(physics2.JointDef {
        limits: .Some(physics2.Limits { low: 0.0, high: 1.5707963 }),
        motor: .Some(physics2.Motor { speed: 2.0, max: 10.0 }),
        ..w.joint_at(frame, door, physics2.Pose {})
    })?
    for _ in 0..120u64 { let _ = w.step(1.0 / 60.0) }
    if w.joint(hinge) is .Some(j) { std.sys.Stdio.write_out("angle ${j.place}, torque ${j.torque}\n")? }

    let from = math.Vec2 { x: -5.0, y: 1.0 }
    let to = math.Vec2 { x: 5.0, y: 1.0 }
    if w.ray_cast(from, to, physics.Lens {}) is .Some(h) {
        std.sys.Stdio.write_out("the ray meets the door at ${h.point.x}: ${h.body == door}\n")?
    }
}
```
