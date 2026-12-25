// Jbel Toubkal, 4,167 m, High Atlas, Morocco: the summit and the two valleys that lead down from it to the refuge, Ikhibi Sud on the left and Ikhibi Nord on the right.
// The shape of the ground is the 30 m model of the Copernicus satellites; what is finer than that is made by us (tools/dem/rock.py), the two couloirs in the black wall and beside it too.
import { pads } from './pads.js';
export default place => ({
  name: 'Toubkal', region: 'High Atlas, Morocco', elev: [4158, 3390], level: 2, lat: 31.06, lon: -7.92, blurb: 'The highest mountain of North Africa. You sleep at the stone refuge, walk up in the dark with an ice axe, and ride down between black and red rock with the dust of the desert in the air.',
  drops: [{ id: 'summit', name: 'Summit', x: 0, z: 920, yaw: 0, foot: 1, note: 'Four hours on foot from the refuge' }, { id: 'north', name: 'The north ridge', x: 250, z: 838, yaw: 35, foot: 1, note: 'On foot, twenty minutes along the ridge from the summit' }, { id: 'balcony', name: 'The balcony', x: -34, z: 352, yaw: 0, foot: 1, note: 'On foot, a flat top between the two valleys' }],
  runs: [
    { name: 'Ikhibi Sud', sub: 'The way everybody walks up', pts: [[0, 920], [-1, 860], [-10, 845], [-25, 844], [-57, 860], [-81, 823], [-123, 807], [-153, 800], [-232, 801], [-247, 765], [-264, 755], [-294, 710], [-358, 573], [-441, 483], [-436, 459], [-396, 414], [-350, 305], [-368, 258], [-368, 115], [-339, 46], [-340, -316], [-329, -347]], hits: 3 },
    { name: 'Ikhibi Nord', sub: 'The quiet valley on the other side', pts: [[253, 839], [348, 778], [363, 705], [415, 637], [437, 570], [428, 509], [390, 445], [384, 414], [397, 382], [406, 276], [391, 247], [330, 195], [337, 163], [332, -447]], hits: 3 },
    { name: 'The bowl', sub: 'Down the crest, then the whole width of the cirque', pts: [[0, 920], [-4, 903], [15, 859], [18, 807], [65, 720], [83, 658], [83, 590], [62, 547], [42, 522], [-37, 462], [-97, 438], [-125, 414], [-309, 321], [-330, 299], [-368, 222], [-368, 111], [-339, 45], [-340, -316], [-329, -347]], hits: 3 },
    { name: 'The two ribs', sub: 'A couloir between two walls, twenty metres apart', pts: [[-33, 355], [-56, 353], [-99, 313], [-150, 296], [-160, 278], [-151, 205], [-154, 142], [-146, 13], [-133, -49], [-136, -193], [-46, -423], [-86, -537], [-77, -602], [-56, -653], [-60, -717]], hits: 4 },
    { name: 'The black couloir', sub: 'Straight through the black wall', pts: [[-31, 355], [-19, 355], [-5, 306], [15, 292], [69, 188], [100, 152], [180, -77], [180, -152], [201, -198], [203, -250], [300, -446]], hits: 4 },
    { name: 'The black wall', sub: 'From ledge to ledge beside the couloir', pts: [[-34, 352], [-58, 321], [-61, 293], [-70, 283], [-71, 244], [-26, 224], [-23, 210], [1, 199], [1, 182], [33, 181], [61, 200], [81, 175], [80, 144], [57, 117], [67, 66], [92, 14], [117, -11], [169, -97], [173, -140], [201, -199], [203, -251], [301, -447]], way: [[-31, 355], [-19, 355], [-5, 306], [15, 292], [69, 188], [100, 152], [180, -77], [180, -152], [201, -198], [203, -250], [301, -447]], hits: 5 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .6, ice: .1, trees: { density: 0, line: 0, size: 1 }, spawn: { x: 0, z: 920 }, far: { bare: 2500, ice: 9000, land: [.29, .175, .105] }, rock: { kind: 'andesite', col: [.245, .150, .108], col2: [.085, .068, .062] }, dress: 'toubkal', posts: [[9, 927, 3, .9]], cairns: [[-70, 866], [-158, 812], [-262, 792]],
    env: { hour: 16.4, dec: -6, cloud: .1, haze: 3, dust: .9, wind: 3, snow: 0, seed: .67, temp: -4 }, layout: T => { pads(T, [[0, 920, 4], [250, 838, 4], [-34, 352, 5]]); return []; },
  },
});
