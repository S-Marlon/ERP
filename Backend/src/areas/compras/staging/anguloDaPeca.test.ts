import { divergenciaDeAngulo, formaNoTexto } from './anguloDaPeca';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`anguloDaPeca: ${msg}`); };

// Caso real: adaptador 90° vinculado ao reto
const msg = divergenciaDeAngulo('ADAPT. 90 M/FG - 9/16 UNF JIC 37 X 9/16 UNF JIC 37', 'ADAPTADOR RETO MACHO JIC X FÊMEA JIC GIRATÓRIA - 9/16"-18 X 9/16"-18');
assert(msg && msg.includes('90°') && msg.includes('reto'), 'adaptador 90° no reto avisa');
console.log('90° vinculado ao reto: ok');

// Bate: sem aviso
assert(divergenciaDeAngulo('ADAPT. 90 M/FG - 9/16 UNF JIC 37', 'COTOVELO 90° MACHO JIC X FÊMEA JIC GIRATÓRIA - 9/16"-18') === null, '90 x 90°');
assert(divergenciaDeAngulo('F.GIR. 90 9/16 UNF JIC 37 X 3/8', 'TERMINAL PRENSÁVEL JIC 37° FÊMEA GIRATÓRIA 90° - 9/16"-18 - 3/8"') === null, 'terminal 90º');
assert(divergenciaDeAngulo('JOELHO 90 SOLD 25MM', 'JOELHO 90º SOLDÁVEL 25') === null, 'símbolo º');
assert(divergenciaDeAngulo('ADAPTADORES - MACHO JIC X FEMEA JIC - 9/16" - 9/16"', 'ADAPTADOR RETO MACHO JIC') === null, 'nota sem ângulo não avisa');
console.log('forma igual: ok');

// Outras divergências
assert(divergenciaDeAngulo('CURVA 45 PVC 25', 'JOELHO 90° PVC 25')?.includes('45°'), '45 x 90');
assert(divergenciaDeAngulo('ADAPTADOR RETO M/F 9/16 JIC', 'COTOVELO 90° MACHO JIC X FÊMEA JIC')?.includes('reto'), 'reto x 90');
console.log('45 x 90 e reto x 90: ok');

// Números que não são ângulo
assert(formaNoTexto('ROLAMENTO 6090 ZZ').angulos.length === 0, 'parte de código');
assert(formaNoTexto('MANG 1/2 X 90 CM').angulos.length === 0 && formaNoTexto('TUBO 90MM').angulos.length === 0, 'medida com unidade');
assert(formaNoTexto('JIC 37 9/16').angulos.length === 0, '37° da rosca JIC não conta');
assert(formaNoTexto('TERM 90º FEM GIR').angulos[0] === '90', '90º');
assert(formaNoTexto('MANGUEIRA R1AT - 3/8" - BAR=180 - PSI=2.650').angulos.length === 0 && formaNoTexto('PSI 90').angulos.length === 0, 'pressão não é ângulo');
console.log('números que não são ângulo: ok');
