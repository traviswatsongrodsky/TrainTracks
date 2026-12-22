# TrainTracks

Live dashboard of Amtrak Northeast Corridor trains approaching a chosen spot on the Shore Line: countdown to the next train each way, origin/destination, lateness, and a live map.

- Data: [Amtraker API](https://amtraker.com) (Amtrak Track Your Train data), refreshed every 30 s.
- Your location is set in the page ("Use my location", tap the map, or paste coordinates) and stored only in your browser.
- Static files, served by GitHub Pages: `index.html` (board and live data), `scene.js` (the Niantic Bay view, live water and 3D train) and `img/` (rendered day, sunset and night views).
- The sky follows the sun at the house. When a train is estimated to pass, it runs through the view: Boston trains right to left, New York trains left to right. Shore Line East passes follow the published timetable.
- **Preview arrival** runs the next train through the view early; it changes nothing on the board. Add `?sky=day`, `?sky=dusk` or `?sky=night` to the address to see a particular sky.
- Without WebGL the water is still and the train is drawn from side views; with reduced motion turned on, trains appear without moving.
- Building outlines in the view © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), heights and aerials from [CT ECO](https://cteco.uconn.edu), skies and materials from [Poly Haven](https://polyhaven.com) (CC0).
- `scripts/retouch_town.py` is the finishing pass on the town (house colours, grass, trees, haze). It has already been applied to `img/scene-*.webp`; run it only on fresh, untouched renders.
