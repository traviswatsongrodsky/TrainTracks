# TrainTracks

Live dashboard of Amtrak Northeast Corridor trains approaching a chosen spot on the Shore Line: countdown to the next train each way, origin/destination, lateness, and a live map.

- Data: [Amtraker API](https://amtraker.com) (Amtrak Track Your Train data), refreshed every 30 s.
- Your location is set in the page ("Use my location", tap the map, or paste coordinates) and stored only in your browser.
- Static files, served by GitHub Pages: `index.html` (board and live data), `scene.js` (the Niantic Bay view, live water and 3D train), `life.js` (drawbridge, boats and birds) and `img/` (rendered day, sunset and night views).
- The sky follows the sun at the house. When a train is estimated to pass, it runs through the view: Boston trains right to left, New York trains left to right. Shore Line East passes follow the published timetable.
- **Preview arrival** runs the next train through the view early; it changes nothing on the board. Add `?sky=day`, `?sky=dusk` or `?sky=night` to the address to see a particular sky.
- The railroad bridge stands open in boating season (April to November) and comes down about a minute before each train sets off through the view. Out of season it stays down and lifts only for a tall boat. Boats and birds come by at random; masts wait for the bridge, low boats pass beneath it. These are scenery, not live vessel or bridge data. The months and timings are at the top of `life.js`; add `?season=summer` or `?season=winter` to see either.
- Without WebGL the water is still and the train is drawn from side views; with reduced motion turned on, trains appear without moving. In both cases the bridge stays down and there are no boats or birds.
- Building outlines in the view © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), heights and aerials from [CT ECO](https://cteco.uconn.edu), skies and materials from [Poly Haven](https://polyhaven.com) (CC0).
- `scripts/retouch_town.py` is the finishing pass on the town (house colours, grass, trees, haze). It has already been applied to `img/scene-*.webp`; run it only on fresh, untouched renders.
- `scripts/build_bridge.py` cuts the lift span out of the scene renders (`img/open-*.webp`, `img/mask-front.webp`). Run it again if `img/scene-*.webp` change.
