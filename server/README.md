# Playing together on your own server

This folder turns the game into a website your friends can open. One of you opens a room, the others open the link, and everybody rides the same mountain. Nobody needs an account, and nothing is stored about anybody.

## What you need

- **A small Linux server.** One processor core and 1 GB of memory are plenty. Ubuntu 24.04 or newer is what these steps are written for.
- **An address**, for example `ride.example.com`, that points to the server. At the company where you bought the address, add an `A` record with the number of your server (and an `AAAA` record if it has an IPv6 number). It takes a few minutes until everybody sees it.
- **Ports 80 and 443 open** to the outside. Many companies have a firewall page of their own for that, besides the one on the server.

Browsers only allow sound threads, controllers with vibration and copying a link on secure pages, so the game needs `https`. Both ways below take care of that and renew the certificate by themselves.

## Way 1: from your own computer, without Docker

You need [Node.js](https://nodejs.org) on your computer, which you have if you play the game already. Open a terminal in the game's folder and write, with your own server and address:

```
node server/deploy/send.mjs root@203.0.113.5 ride.example.com
```

It packs the game (about 110 MB), copies it over, installs what it needs, starts it, and tells you the address. It asks for the server's password if you use one.

**A new version of the game?** Run the same line again. If the new one does not start, the old one is put back. Friends who are riding at that moment see that the server is starting again and open a new room.

If you are already on the server and have the game's folder there, this does the same: `sudo sh server/deploy/install.sh ride.example.com`

What the script changes on the server: the game goes to `/opt/sidecut` with its own copy of Node.js, a service called `sidecut` runs it as a user without any rights, and Caddy (a web server) brings the certificate. If Caddy is there already and serves other sites, they stay as they are: the script adds one line at the end of `/etc/caddy/Caddyfile` (the old file is kept beside it as `Caddyfile.before-sidecut`) and takes a free port. If a different web server is there, the script stops before it changes anything. The game itself listens only inside the server, on `127.0.0.1`; nobody reaches it past Caddy.

**Taking it off again.** On the server: `sudo sh /opt/sidecut/uninstall.sh`. It takes away the service, its user, `/opt/sidecut`, `/etc/sidecut.env`, the one line in Caddy's file and `/etc/caddy/sidecut.caddy`. Your other sites and Caddy stay as they are; Caddy only reads its file again.

## Way 2: with Docker

On the server, in the game's folder:

```
cp server/.env.example server/.env
nano server/.env                       # put your address behind DOMAIN=
docker compose -f server/compose.yaml up -d --build
```

For a new version, copy the new files over the old ones and run the last line again. To stop it: `docker compose -f server/compose.yaml down`.

## Is it running?

Open `https://ride.example.com/health`. It says how many rooms are open and how many people ride, for example `{"ok":true,"rooms":1,"riders":3}`.

| | Without Docker | With Docker |
|---|---|---|
| What it says | `journalctl -u sidecut -n 50` | `docker compose -f server/compose.yaml logs game` |
| Start again | `sudo systemctl restart sidecut` | `docker compose -f server/compose.yaml restart` |
| What Caddy says | `journalctl -u caddy -n 50` | `docker compose -f server/compose.yaml logs caddy` |

- **The page does not open at all.** The address does not point to the server yet, or ports 80 and 443 are closed at the company the server comes from.
- **The game opens, but RIDE TOGETHER is missing from the menu.** The page came from another place than this server. Open it under your own address.
- **A friend jumps about.** Look at the number behind the name in the list of riders. Over about 200 MS the way to the server is long: a server nearer to all of you helps more than a faster one.

## Settings

Without Docker they go into `/etc/sidecut.env`, with Docker into `server/.env`, one `NAME=value` a line. Then start it again. Those marked with a star have to be added to `server/compose.yaml` as well if you use Docker.

| Name | Usual | What it is |
|---|---|---|
| `SERVER_NAME` | | A name for your server, kept in the page |
| `MAX_RIDERS_PER_ROOM` | 8 | Riders in one room, 2 to 32 |
| `MAX_ROOMS` | 12 | Rooms at the same time |
| `MAX_RIDERS` | 48 | Riders in all rooms together |
| `MAX_PER_ADDRESS` * | 12 | Riders from one home network |
| `MAX_ROOMS_PER_ADDRESS` * | 3 | Rooms opened from one home network at the same time |
| `IDLE_MINUTES` * | 30 | After this long without moving a rider has to come back by himself |
| `KEEP_PLACE_SECONDS` * | 45 | How long a place is kept when a line breaks |
| `MAX_WORLD_KB` * | 256 | How large a mountain that somebody built may be |
| `MAX_DIGS` * | 300 | Shovelled jumps in one room |
| `MAX_MEMORY_MB` * | 400 | Over this no new rooms are opened |
| `ALLOWED_ORIGINS` | | Other websites whose pages may use your rooms, with commas between them. Usually nothing |
| `HOST`, `PORT` * | 0.0.0.0, 8080 | Where it listens. Both ways above set this for you |
| `TRUST_PROXY` * | 0 | 1 only when a web server of your own stands in front, as in both ways above. Otherwise strangers could lie about where they come from |
| `QUIET` * | 0 | 1: write nothing down |
| `RATE_FACTOR` * | 1 | 2 allows everybody twice as much per second before the server says no |

## Another web server is already there

If it is Caddy, installed as a program, way 1 does everything. If it is Caddy inside Docker, put your address into `server/.env` as above, start only the game with `docker compose -f server/compose.yaml up -d --build game`, bring both into one Docker network (`docker network connect sidecut_default NAME-OF-YOUR-CADDY`), and add this to your own Caddyfile:

```
ride.example.com {
  reverse_proxy sidecut-game-1:8080
}
```

With any other, let that one pass everything on. Install Node.js 20 or newer, run `npm ci --omit=dev` in `server/`, and start `HOST=127.0.0.1 TRUST_PROXY=1 node server.mjs` as a service (`server/deploy/sidecut.service` is a template). For nginx, inside the `server` block that has your certificate:

```
location / {
  proxy_pass http://127.0.0.1:8080;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_read_timeout 120s;
  proxy_buffering off;
}
```

## Only at home, or only to try it

`cd server`, `npm ci`, `node server.mjs`, then open `http://localhost:8080`. Others in the same house can open `http://` and the number of your computer with `:8080`; without `https` their browser plays the sound in a simpler way and does not let controllers vibrate or links be copied by a button.

## What it costs

One rider sends about 4 KB a second, and receives about 4 KB a second for every friend in the room who is near. Eight friends in one room need about 0.25 MB a second out of the server together, less than 1 GB an hour. The first visit fetches the mountain, up to some tens of MB; after that the browser keeps it.

## Who can see what

- A room can only be found by its code: eight characters from a random source, more than a million million possibilities, and whoever guesses wrong a few times has to wait.
- The server checks every message and passes on only what a rider may send: movement, a name of up to 16 letters, clothes, signs, results, dug snow. There is no free text and no way to send files.
- Riders do not learn each other's internet addresses. The server writes no names and no addresses down, and forgets a room when the last one leaves.
- The scores in a jam or race come from each rider's own game. The server throws out what cannot be, but it cannot see through a friend who cheats well.
