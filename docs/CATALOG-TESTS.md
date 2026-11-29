# Live catalog check

Checked 2026-11-29T09:06:12.225Z against Audius and the local catalog through the federated API. Apple Music: not configured (no developer token); Spotify: not connected. A name or title text match is not proof of artist identity, rights ownership, an official release, or song availability in another storefront. Audius results can be remixes, covers, uploads or accounts with identical names. Counts are relevant matches in the requested first two 20-result provider pages, not complete totals. Playable means the provider metadata marked a track streamable and ungated; this is not proof that every stream was played.

| Query | Artist text matches | Tracks (streamable) | Albums | Playlists | Further pages? | Provider issue |
|---|---:|---:|---:|---:|---|---|
| Hev Abi | 0 | 1 (1) | 0 | 0 | possibly | None reported |
| Al James | 0 | 0 (0) | 0 | 0 | possibly | None reported |
| DENY | 36 | 39 (36) | 0 | 1 | possibly | None reported |
| The Weeknd | 0 | 40 (38) | 0 | 9 | possibly | releases: Audius returned 429 (rate limited; try again shortly) |
| Drake | 40 | 39 (36) | 0 | 39 | possibly | None reported |
| Travis Scott | 8 | 39 (39) | 0 | 2 | possibly | None reported |
| Giveon | 1 | 18 (18) | 0 | 0 | possibly | None reported |
| Bruno Mars | 0 | 40 (30) | 0 | 0 | possibly | artists: Audius returned 429 (rate limited; try again shortly) |
| Billie Eilish | 10 | 40 (38) | 0 | 8 | possibly | None reported |
| Frank Ocean | 5 | 40 (27) | 0 | 3 | possibly | None reported |
| Kendrick Lamar | 5 | 40 (39) | 0 | 5 | possibly | None reported |

These checks do not certify any account as the requested artist. In particular, a track such as “Hev Abi - Headshot” was returned under the uploader name **watsuya**; it must not be represented as an official artist track. Audius returned no qualifying Hev Abi artist on the checked pages. Results and availability may change.

## Song title checks

Counts below are text-matching Audius tracks from the first 20-result page. They are not proof that a result is the intended original recording. Apple Music was disconnected, and this was not a test of its catalog.

| Query | Matching results | Marked streamable | Further page? | Example provider title / uploader |
|---|---:|---:|---|---|
| Headshot | 20 | 19 | possibly | HeadShot / SYNN BEATS |
| Alam Mo Ba Girl | 0 | 0 | no reported next page | — / — |
| Para Sa Streets | 0 | 0 | no reported next page | — / — |
| Water | 20 | 16 | possibly | Water / Ben Cura |
| Blinding Lights | 20 | 18 | possibly | BLINDING LIGHTS / XX PHATZ |
| Starboy | 20 | 18 | possibly | Starboy / Lofi Beats |
| Die For You | 18 | 16 | possibly | DIE FOR YOU / XX PHATZ |
| Snooze | 20 | 19 | possibly | COST. With dim. / snooze💤 |
| Best Part | 15 | 14 | possibly | Best Part / SYNN BEATS |
| Nights | 19 | 19 | no reported next page | NIGHTS / Bafu |
