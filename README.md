# AFTER AGI — глава 1: THE BLACKOUT

Играть: https://vitalijtrt.github.io/after-agi/ (после включения GitHub Pages)

Браузерная 3D-игра на Three.js (ES-модули, без сборки). Запуск: любой статический сервер из этой папки, затем `index.html`.

- `js/world.js` рельеф, дороги, вода, столкновения · `js/buildings.js` фасады и кровли · `js/veg.js` лес и трава · `js/sky.js` погода и солнце
- `js/interiors.js` интерьеры · `js/props.js` машины, железная дорога, узлы · `js/human.js`, `js/npc.js` люди и распорядок
- `js/story.js` миссии и диалоги (данные) · `js/game.js` правила · `js/player.js`, `js/input.js`, `js/ui.js`, `js/audio.js`, `js/drones.js`
- `data/world.json` здания и дороги (метры от 57.0925 N, 24.5464 E), `sdf.png` расстояния до дорог и воды, `cls.png` типы земли, `height.png` рельеф

Расширение карты: добавить здания и дороги в `world.json`, увеличить `w`/`h` и пересобрать растровые слои.

Картографические данные: © участники OpenStreetMap, лицензия ODbL.
