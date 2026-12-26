# physics

What `physics2` and `physics3` of [blood-physics](https://github.com/R3DIANCE/blood-physics) share:
handles, filters, surfaces and the lens of a ray cast, and inside the box tree, contact pairs,
islands, sleeping and graph colouring. It does nothing alone. Add it beside one of the two, to name
its types:

```sh
blood pkg add github:R3DIANCE/blood-physics@v0.1.0 --path core --name physics
```

| | |
|---|---|
| `BodyId`, `ShapeId`, `JointId` | 8-byte handles with generations: an old handle never reaches the slot's next owner |
| `Kind` | `Static`, `Kinematic`, `Dynamic` |
| `Surface` | friction, restitution, rolling resistance |
| `Filter` | category and mask bits and a group: which shapes collide |
| `Lens` | category and mask bits and a body to leave out: what a ray cast, shape cast or overlap test sees |
| `Refused` | why a definition was not accepted |
| `Counts` | what is in a world and what its last step did |
| `cos_sin`, `atan2` | with the same bits on every system |
