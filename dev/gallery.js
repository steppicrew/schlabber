import { ANIMALS, DRINKS, animalSVG, drinkIcon } from '../app/js/data.js';

const happy = location.hash === '#happy';
document.getElementById('animals').innerHTML = ANIMALS.map((a, i) =>
  `<figure>${animalSVG(a, 0.55, i, { happy })}<figcaption>${a.name}</figcaption></figure>`).join('');
document.getElementById('icons').innerHTML = DRINKS.map((d) =>
  `<figure>${drinkIcon(d)}<figcaption>${d.name}</figcaption></figure>`).join('');
