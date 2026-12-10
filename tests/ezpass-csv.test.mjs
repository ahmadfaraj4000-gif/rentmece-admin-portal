import test from 'node:test';
import assert from 'node:assert/strict';
import { readEzpassCsv } from '../src/lib/ezpassCsv.js';

const header='Lane Txn ID,Tag/Plate #,Posted Date,Agency,Entry Plaza,Exit Plaza,Class,Date,Time,Amount,Post Txn Balance';
const line='0012," 00810002",11/30/2026,NYSTA,,"Exit, East",2L,11/29/2026,11:25:04 AM,$-1.74,172.58';
test('reads untouched NY exports with BOM, quoted commas, blank fields and leading zeros',()=>{
  const [r]=readEzpassCsv('\uFEFF'+header+'\r\n'+line+'\r\n');
  assert.equal(r['Lane Txn ID'],'0012'); assert.equal(r['Tag/Plate #'],'00810002');
  assert.equal(r['Exit Plaza'],'Exit, East');assert.equal(r['Entry Plaza'],'');
});
test('rejects missing headers, malformed records and conflicts before import',()=>{
  assert.throws(()=>readEzpassCsv(header.replace('Posted Date','Status')+'\n'+line),/Missing columns/);
  assert.throws(()=>readEzpassCsv(header+'\n'+line+',extra'),/format error/);
  assert.throws(()=>readEzpassCsv([header,line,line.replace('$-1.74','$-7.46')].join('\n')),/Conflicting entries/);
  assert.equal(readEzpassCsv([header,line,line].join('\n')).length,2);
});
