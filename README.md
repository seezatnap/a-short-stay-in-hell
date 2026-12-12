# A Short Stay in Hell

[Explore the library](https://a-short-stay-in-hell.seezatnap.com/) in a WebGL 2 browser. Walk the stacks, take the switchback stairs and read any book. There is no assigned volume. The submission box stays in the lobby as a fixture.

## Controls

| Action | Controls |
| --- | --- |
| Walk and sprint | WASD and Shift |
| Look around | Mouse, drag or arrow keys |
| Open a book or use a fixture | Click, E or Space |
| Jump over the railing | Space while close to the rail and facing the chasm |
| Steer in free fall | WASD or the touch stick, relative to where you look |
| Try to catch a balcony | E or the Grab rail button within 1.25 m of either edge |
| Take the highlighted or open book | T, or B in the reader |
| Reopen a carried book | B |
| Return or throw a carried book | R to return, Q at the railing to throw |
| Open the catalogue | Tab or C |
| Wait, mute, toggle fullscreen | T away from a book, M, F |
| Help and settings | H for help, Esc or P for the menu |

In the reader, use the left and right arrows, A and D, the wheel or a swipe to turn pages. G selects a page, Home and End go to the first and last pages, V switches the spread, Z zooms and C returns to a highlighted match. Press E or Esc to close. On touchscreens, move with the stick and drag the view to look around.

You start in the middle of the library on **floor PRIME, side A, aisle 00**. The stairs lead to **PRIME+1** above and **PRIME-1** below.

You can carry one book. Taking another returns the previous one to its shelf. The lights switch on at 6 AM and off at 10 PM. Books thrown into the chasm reappear at dawn. Opposite stair lobbies line up every 320 metres. Each interval contains five aisles.

## Reading locations

The signs, catalogue and reader use **base 36**. The digits run from 0 to 9 and then A to Z, so `09` is followed by `0A` and `0Z` by `10`. Enter the codes in either case. Clocks, page numbers, distances and counts such as floors fallen stay in decimal.

* **Floors** count from `00` at the bottom. You can also enter an offset from the middle. For example, `PRIME+A` is ten levels up and `PRIME-9IM7R` is 15,985,143 levels down. An absolute code starting with the word PRIME has a leading zero to distinguish it from the middle floor.
* **Stations and aisles** increase in the same physical direction on both sides. They count outward from the middle in signed base 36. Heading straight ahead at the start takes you toward negative aisles. Walking 6.08 km from aisle `00` takes you to `-2N` or `2N`, depending on direction. Each has different books.
* **Shelves and slots** run from `00` to `2M` within each aisle. Shelf 29 and slot 47 in decimal are marked `0T` and `1B`.
* **Distant locations** show an ellipsis and the last six base-36 digits of each coordinate that is too long to display. Save the full location as a `.hell` file to find the same book again.

## Crossing the chasm

Walking and sprinting stop at the rail. Jump to enter the shaft. The flight display shows your speed, floors passed and distance from each side. Steer back toward either railing to try a grab. Each attempt has a 1 in 4 chance of success (25%).

* A catch leaves you on your side on the balcony. You wake fully healed at the landing spot at 6 AM the next day.
* If you miss, you die and keep falling. At 6 AM the next day you wake in free fall at 55 m/s, still near the same rail. Steer or try another grab. Only a successful catch gets you back onto the stacks.

While flying, one real second advances the library clock by one second. The fall accelerates toward 55 m/s. After a miss, the game applies that speed to the remaining time until recovery, counting 3.84 m per level. Both outcomes clear the blood, restore discarded books and leave your carried volume and catalogue route intact.

## Catalogue

Each HELL/1 address generates a reproducible volume of 410 pages, with 40 lines of 80 printable ASCII characters per page. The browser computes text and addresses locally. Save the complete text as a `.txt` file or the full address as a `.hell` file.

Older `.hell` locations and full book files still identify the exact same volumes. Load the file to see its updated physical address. The horizontal expansion changed the meaning of older handwritten coordinates outside the central area.

* **Text match** searches books in order of straight-line distance to their spines. Case and spaces matter. A match can span printed lines or pages. Try `HEL` from the starting position. Long phrases can take impractically long to locate this way. The separately labelled verified match provides a book containing the text without claiming it is nearest.
* **Exact book match** inverts one complete volume. Short input is padded on the right with spaces.
* **Guide me** marks the route, including any required crossing and stair flights. An address can be far beyond a practical walking distance.

## Physical extent and address mapping

| Axis | Count | Physical span |
| --- | --- | --- |
| Along the stacks | X = 19^3006 × 95^654055 aisles | ≈ 5.974 × 10^1,297,369 light-years |
| Bottom to top | (Y + 1)/2 levels, with Y = 5^3006 × 95^654937 gallery rows | ≈ 5.972 × 10^1,297,369 light-years |

The width and height differ by about 0.035%. The calculation uses 64 m per aisle including the share of each station and 3.84 m per level. The gap between the railings remains about 100 ft. The camera moves to a nearby station origin as you travel. The game retains the exact global address through walking, falling, crossing the chasm and climbing stairs.

The [book permutation](src/books/mapping.ts) and the HELL/1 byte format are unchanged. The [physical layout](src/books/address.ts) decodes the 1,312,000 base-95 digits as follows.

1. Split each of the first 3,006 digits into a horizontal remainder modulo 19 and a vertical quotient from 0 to 4. The original digit is exactly 19 × quotient + remainder.
2. The next 654,054 digits extend the horizontal coordinate. The next 654,937 extend the gallery row. The third-to-last digit completes the horizontal coordinate after adding 47 modulo 95, keeping the original starting books in aisle 00.
3. Divide the gallery row by two and round down for the level. Even rows are side B and odd rows are side A. Only the highest level has a single gallery, on B.
4. The final two digits select one of 95 shelves and 95 slots. Every step is reversible. X × Y × 95² equals 95^1,312,000, exactly one position for every possible book.

The [coordinate arithmetic](src/books/coordinates.ts) keeps common leading digits implicit. The [distance calculation](src/game/distance.ts) subtracts coordinates before taking logarithms so adjacent shelves stay distinguishable at either extreme.

## Development

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Use `npm run build` to type-check and produce the static site in `dist/`. Run `npm run preview` to inspect that build.

```sh
npm test
npx playwright install chromium webkit
npm run test:browser
npm run test:browser -- --webkit --no-bench
```

The browser tests exercise the production bundle, including book generation and downloads, catalogue guidance, rapid stair travel, the daily cycle, both outcomes of a grab, opposite lobby alignment and touch controls. They save screenshots under `output/browser/`. Use `npm run test:browser -- --dive-only` for the chasm and crossing checks or `npm run test:browser -- --gallery-only` for the 18.24 km horizontal traversal. Set `GAME_URL` to test a deployed build instead of starting the local preview.

## Hosting

The Docker build runs the unit tests, compiles the site, and serves only the static output with an unprivileged nginx process on port 3000. The health check is `/api/health`. Versioned assets are cached for a year and the HTML is revalidated on each visit.

Pushes to `main` build and publish the image. With the repository variable `DEPLOY_ENABLED=true`, GitHub Actions requests that exact commit over SSH. The Droplet runs an installed copy of [the restricted release script](deploy/release.sh) as a forced command. Updates to that script require a separate installation on the host. A failed container health check restores the previous image when available.

The public hostname loads the shared Google Analytics tag with ad features and analytics storage disabled. You can turn it off entirely in Settings. The game processes book files, catalogue searches and locations locally.
