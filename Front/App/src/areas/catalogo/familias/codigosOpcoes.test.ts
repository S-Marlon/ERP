import { codigoEncanamento, codigosAlterados, codigosRepetidos, polegadaDoValor } from './codigosOpcoes';

const ok = (c: boolean, m: string) => { if (!c) throw new Error(m); };

ok(polegadaDoValor('3/4"') === '3/4' && polegadaDoValor('3/4"-14') === '3/4' && polegadaDoValor('1.1/4"') === '1.1/4', 'polegada do texto');
ok(polegadaDoValor('1 1/2"') === '1.1/2' && polegadaDoValor('2 pol') === '2' && polegadaDoValor('25 MM') === '', 'espaço e "pol"; mm não é polegada');
ok(codigoEncanamento('3/4"') === '25' && codigoEncanamento('1/2"-14') === '20' && codigoEncanamento('1"') === '32' && codigoEncanamento('5/8"') === '', 'mm do encanamento');
console.log('encanamento: ok');

const opcoes = [{ id: 1, valor: '1/2"', codigo: '08' }, { id: 2, valor: '3/4"', codigo: '12' }, { id: 3, valor: '1"', codigo: '16' }];
const alt = codigosAlterados(opcoes, { 1: '08', 2: ' 25 ' });
ok(alt.length === 1 && alt[0].id === 2 && alt[0].codigo === '25', 'só o que mudou');
ok(codigosRepetidos(opcoes, { 2: '16' }).has('16') && codigosRepetidos(opcoes, { 2: '25' }).size === 0, 'código repetido');
console.log('alterados e repetidos: ok');
