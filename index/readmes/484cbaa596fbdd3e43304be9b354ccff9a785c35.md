# eventemitter.shared

Events that a client and a server share, for [Blood](https://blood-lang.org/): one contract for both
programs, broadcasts and rooms, requests with replies, and nothing lost or repeated when a connection
breaks and comes back. It works over any connection, because it never opens one: it hands you bytes
to send, and you hand it the bytes that arrived.

```sh
blood pkg add github:R3DIANCE/blood-eventemitter@v0.3.0 --path shared --name eventemitter.shared
```

```blood
namespace app

/// What a client may send.
@derive(bind.Pack, eventemitter.shared.Contract)
enum ToServer {
    Enter { name: str },
    /// Only for those who have entered.
    @eventemitter.shared.Contract(level: 1)
    Say { text: str },
}

/// What the server sends.
@derive(bind.Pack, eventemitter.shared.Contract)
enum ToClient {
    Said { who: str, text: str },
}

const LOBBY: u64 = 1

struct Backend {
    net: eventemitter.shared.Server<ToServer, ToClient>,
    names: Map<eventemitter.shared.Peer, str> = Map.new(),
}

/// Handles everything that has arrived.
fn Backend.run(mut b: Backend) {
    while b.net.next() is .Some(got) {
        match got {
            .Event { from, event: .Enter { name }, .. } => {
                b.names.put(from, name)
                b.net.set_level(from, 1)
                b.net.join(from, LOBBY)
            },
            .Event { from, event: .Say { text }, .. } => {
                let who = b.names.get_cloned(from) ?? "?"
                b.net.send(.Room(LOBBY), .Said { who, text })
            },
            .Left { peer, .. } => { let _ = b.names.take_or_default(peer) },
            _ => (),
        }
    }
}

fn main() needs { std.sys.Stdio, std.sys.Random } fails { std.sys.IoError, std.os.Errno } {
    let limits = eventemitter.shared.Limits {}
    let secret = std.sys.Random.bytes(32)?
    let backend = Backend { net: eventemitter.shared.Server.new(limits, secret.view_of()) }
    let client: eventemitter.shared.Client<ToServer, ToClient> = eventemitter.shared.Client.new(limits)

    client.send(.Enter { name: "Ada" })
    client.send(.Say { text: "Hello" })

    // A connection in memory. Between two programs, this is your socket.
    let .Some(link) = backend.net.open(0) else { return }
    client.open(0)
    eventemitter.shared.carry(mut backend.net, link, mut client, 0)
    backend.run()
    eventemitter.shared.carry(mut backend.net, link, mut client, 0)

    while client.next() is .Some(got) {
        if got is .Event { event: .Said { who, text }, .. } { std.sys.Stdio.write_out("$who: $text\n")? }
    }
}
```

```text
Ada: Hello
```

The package needs no permissions (`caps: []`); the program above needs `.Stdio` and `.Random`. Its one
dependency is Blood's own `blood_core`. A chat over TCP with two separate programs is in
[chat](https://github.com/R3DIANCE/blood-eventemitter/tree/main/examples/chat).

## The contract

Two enums, one for each direction. That way the compiler refuses to send an event in the wrong
direction, and each `match` has only the events that can arrive. An event that goes both ways is in
both enums. An event's number is its place in the enum.

When a client connects, both sides compare a fingerprint of all names, types and rules. If it
differs, the client gets `Left { why: .OtherContract }` and nothing is ever read in a wrong way. So
a change of the contract means that both programs are updated.

`@eventemitter.shared.Contract(..)` on an event sets how it travels:

| | |
|---|---|
| `delivery: .Sure` (the default) | in order, exactly once while the session lives |
| `delivery: .Latest` | at most once; replaces an older one that still waits, and is dropped when a newer one has arrived. For positions and other states. `key: true` on an unsigned number, such as a player's id, keeps apart what does not replace each other |
| `delivery: .Loose` | at most once; for what is worthless when it is late |
| `level: 1` | only for clients that you gave this level with `set_level` |

## Local or remote

`send` always goes to the other side, and only there. For your own side there are the emitters of
[eventemitter](../eventemitter/README.md), and an event for both takes both lines. What arrives comes
out of `next`, and you hand it to `emit` or handle it in a `match`. Nothing that arrives is ever
passed on by itself.

A server sends to `.One(peer)`, `.All`, `.AllBut(peer)`, `.Room(id)` or `.RoomBut { room, but }`, and
with `send_to` to any list of clients. An event is packed once for all of them.

## Requests

```blood
let ticket = client.ask(.Add { a: 2, b: 3 }, now, 5000)
```

The server gets the event with an `ask` and answers with `server.reply(ask, .Sum(5))`. The client
gets `.Reply { ticket, event }`, or `.Unanswered { ticket }` after 5000 milliseconds. A server can ask
a client the same way.

`client.send` returns a `Sent`, and `client.arrived(sent)` tells whether the server has confirmed it.

## Your connection

| your loop | server | client |
|---|---|---|
| connected | `open(now)` gives a `Link` | `open(now)` |
| a packet arrived | `receive(link, bytes, now)` | `receive(bytes, now)` |
| the connection broke | `close(link, now)` | `close(now)` |
| what happened | `next()` | `next()` |
| some ten times a second | `tick(now)` | `tick(now)` |
| packets to send | `ready()` gives each `Link` with some, then `write(link, now, mut out)` until it is not `.Send` | `write(now, mut out)` until it is not `.Send` |

`now` is in milliseconds and does not go back. A packet has to arrive in one piece, as with a
WebSocket. For a stream such as TCP, `Stream` and `put_in_stream` mark where packets end.
For UDP set `unreliable: true` and `packet: 1200`: then what got lost is sent again.

`Backoff` says how long to wait before you connect again.

For TCP, [eventemitter.net](../net/README.md) does all of this, with an event loop and connecting again.
It is a package of its own, so that you get no permissions you do not need here. For the same reason `Backoff` is its own and not from Blood's `schedule`, which needs
`.Clock`.

## What is guaranteed

A session starts when a client connects for the first time, and it survives broken connections for
`keep` milliseconds.

- While the session lives, `.Sure` events and answers arrive exactly once and in order, whatever the
  connection does.
- When it ends, events that were on their way may have arrived or not, but none arrives twice. If it
  could not be resumed, the client's `Opened` counts them in `lost`, and it starts empty. A server
  that restarts ends all sessions.
- `.Latest` and `.Loose` events arrive at most once, over any connection. They are not sent again.
- If more than `waiting` events are unconfirmed, a client's `send` returns `.None`, and a server ends
  the session of that client with `.TooSlow`. If more than `loose` others wait, the oldest is
  dropped.

"Arrived" means that the other program got it out of the packet. What it does with it is not known.

## Security

- **This package neither encrypts nor signs in.** Use a connection that encrypts, such as TLS, and
  sign clients in with events of your contract. Who can read an unencrypted connection can take
  over its session.
- The sender in `from` comes from the server's own table, never from the packet.
- A client can do nothing but send events. It cannot join a room or reach another client unless your
  code does that. Check each event before you act on it.
- Every client is limited in bytes and events for each second, packet size, open requests, rooms and
  what may wait for it. [Limits](limits.blood) has the numbers. Who sends more or sends bytes that
  nobody with this contract sends loses the session.
- A packet cannot claim more than it has: a few bytes cannot cause a large allocation or much work.
  Tests feed random and changed packets to both sides.

## Memory

| | bytes |
|---|---|
| client of a server | 328, and 32 for its connection |
| waiting event | the event once, and 4 for each client it goes to (8 for `.Latest` and `.Loose`) |
| in a packet | 1 for each event with less than 32 bytes, 2 with less than 4,096, and 2 to 28 for the packet |

Once warm, sending and receiving do not allocate, except for what your events own, such as a `str`.

## Speed

On an i7-14700KF, for an event with a number and two coordinates:

| | |
|---|---|
| pack it, read it | 3.9 ns, 2.7 ns |
| to 1 client, with its packet and confirmation | 47.7 ns |
| to 100 clients | 3.2 us |
| to 10,000 | 332.6 us |
| 100 events from a client to the server, handled and confirmed | 3.4 us |

These are without a network. How they were measured is in
[BENCHMARKS.md](https://github.com/R3DIANCE/blood-eventemitter/blob/main/BENCHMARKS.md).

## Limits

- An event has to fit into one packet. Send files in parts.
- A lost packet makes everything after it come again, which is simple but not the best use of a
  connection that loses a lot.
- Server and client belong to one thread each.
- An entity of `blood-ecs` or a `Listener` means something only in the program that made it. Send ids
  of your own.

## Licence

MIT
