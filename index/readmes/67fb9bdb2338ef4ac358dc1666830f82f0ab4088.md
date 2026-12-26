# eventemitter.net

Events between a client and a server over TCP, for [Blood](https://blood-lang.org/): it carries
[eventemitter.shared](../shared/README.md) with the event loop of
[blood-net](https://github.com/R3DIANCE/blood-net), and connects again when a connection breaks.

```sh
blood pkg add github:R3DIANCE/blood-net@v0.1.1 --path net --caps Clock,Net,Random
blood pkg add github:R3DIANCE/blood-eventemitter@v0.3.0 --path net --name eventemitter.net --caps Clock,Net,Random
```

The order matters. Blood lets nobody but your project give a package access to the network, and the first
command does that for `net`.

```blood
namespace app

@derive(bind.Pack, eventemitter.shared.Contract)
enum ToServer { Say(str) }

@derive(bind.Pack, eventemitter.shared.Contract)
enum ToClient { Said(str) }

fn main() needs { net.System, std.sys.Stdio } fails { net.Error, std.sys.IoError, std.os.Errno } {
    let limits = eventemitter.shared.Limits { clients: 100 }

    // The server.
    let secret = std.sys.Random.bytes(32)?
    let server: eventemitter.shared.Server<ToServer, ToClient> = eventemitter.shared.Server.new(limits, secret.view_of())
    let host = eventemitter.net.Host.new()
    let its_loop = net.Loop.open(eventemitter.net.config(limits))?
    defer { its_loop.close() }
    let port = its_loop.listen(std.sys.SocketAddr.localhost(0))?

    // A client. Usually this is another program.
    let client: eventemitter.shared.Client<ToServer, ToClient> = eventemitter.shared.Client.new(limits)
    let guest = eventemitter.net.Guest.new(std.sys.SocketAddr.localhost(port))
    let my_loop = net.Loop.open(eventemitter.net.config(limits))?
    defer { my_loop.close() }
    client.send(.Say("Hello"))

    while !client.is_over() {
        host.turn(mut its_loop, mut server, 5)?
        while server.next() is .Some(got) {
            if got is .Event { event: .Say(text), .. } { server.send(.All, .Said(text)) }
        }

        guest.turn(mut my_loop, mut client, 5)?
        while client.next() is .Some(got) {
            if got is .Event { event: .Said(text), .. } {
                std.sys.Stdio.write_out("$text\n")?
                client.leave()
            }
        }
    }
}
```

```text
Hello
```

Your project's manifest needs `caps: [.Clock, .Net, .Random]` too, and `.Stdio` for this program.

## How it works

`turn` sends what is there to send, waits up to so many milliseconds for packets, and hands them to
your `Server` or `Client`. Then you take out of `next` what has happened. In a program that only
serves, wait some 50 milliseconds: a packet ends the wait at once, and it should not be more than a
tenth of a second.

- **Connecting again.** A `Guest` tries again after a quarter of a second, then after twice as long
  each time, up to 15 seconds, and each client waits somewhat differently. What was sent meanwhile
  arrives then, once and in order. `Guest.with` takes a `Backoff` with other times. It stops when the
  session is over, for example because the contract is another one.
- **Slow and greedy clients.** `Limits` of `eventemitter.shared` decide who sends too much or takes too
  little. `config` sets those of the loop to match. You may change others in what it returns, but not
  `framing`.
- **Other connections in the same loop.** Call `net.Loop.turn` yourself, and hand `event` the events
  that belong here and `flush` the loop.

## Limits

- **Nothing is encrypted**, as neither package encrypts. Use it on one computer, in a network you
  trust, or through a tunnel.
- `Guest` takes an address, not a name. `std.sys.Dns` finds the address.
- In front of each packet stands its length in 4 bytes, highest first. Use it on both sides:
  `Stream` of `eventemitter.shared` has the lowest first.
- TCP only. For UDP or WebSockets call `Server` and `Client` as
  [their guide](../shared/README.md#your-connection) shows.

Tests run both sides over real connections that break again and again, with a server that comes late,
with another contract, and with strangers who send nonsense.

## Licence

MIT
