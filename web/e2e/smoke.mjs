import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {emptyBook} from '../src/core.js';

const browser=await chromium.launch({channel:'chromium',executablePath:process.env.FINANZAS_CHROME});
try {
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:'dark'});
page.setDefaultTimeout(30000);
const user={id:'dde00000-aaaa-4aaa-aaaa-000000000001',email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',created_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{}};
const payload=emptyBook();
payload.ledger.timeZoneIdentifier='Europe/Madrid';
payload.ledger.accounts.push({id:'abc00000-aaaa-4aaa-aaaa-000000000001',name:'Banco de prueba',type:'bank',initialBalance:100000,openingDate:'2020-01-01T00:00:00Z',isArchived:false});
let originalRevision=4;
let row={user_id:user.id,revision:originalRevision,updated_at:new Date().toISOString(),payload};
const token='eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.eA';
const errors=[];
let linkedAccount=null;
const failures=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('requestfailed',request=>failures.push([new URL(request.url()).pathname,request.failure()?.errorText]));
await page.route('https://oflerogsjjpjputcspcc.supabase.co/**',async route=>{
  const request=route.request(), path=new URL(request.url()).pathname;
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(path.endsWith('/auth/v1/token')) return route.fulfill({headers:cors,json:{access_token:token,refresh_token:'fixture',expires_in:3600,token_type:'bearer',user}});
  if(path.endsWith('/finance_snapshots')) return route.fulfill({headers:cors,json:[row]});
  if(path.endsWith('/finance_expense_key')) {
    const {p_action,p_account}=request.postDataJSON();
    if(p_action==='create') {
      linkedAccount=p_account;
      return route.fulfill({headers:cors,json:{account:p_account,token:'a'.repeat(64)}});
    }
    if(p_action==='revoke') linkedAccount=null;
    return route.fulfill({headers:cors,json:{account:linkedAccount}});
  }
  if(path.endsWith('/put_finance_snapshot')){
    const body=request.postDataJSON();
    assert.equal(body.p_user_id,user.id);
    if(body.p_expected_revision!==row.revision)return route.fulfill({headers:cors,status:409,json:{code:'40001'}});
    row={...row,revision:row.revision+1,payload:body.p_payload};
    return route.fulfill({headers:cors,json:[row]});
  }
  return route.fulfill({headers:cors,json:{}});
});
await page.goto('http://127.0.0.1:4173/nuevo-gasto');
await page.getByLabel('Correo electrónico').fill(user.email);
await page.getByLabel('Contraseña',{exact:true}).fill('fixture-password');
await page.getByRole('button',{name:'Entrar'}).click();
const dialog=page.getByRole('dialog');
await dialog.getByLabel('Importe en euros').fill('12,50');
await dialog.getByLabel('Categoría',{exact:true}).selectOption({label:'Restaurantes'});
await dialog.getByLabel('Concepto').fill('Café de prueba');
assert.match(await dialog.getByLabel('Fecha',{exact:true}).inputValue(),/^\d{4}-\d\d-\d\d$/);
await dialog.getByRole('button',{name:'Guardar'}).click();
await page.getByText('Café de prueba',{exact:true}).waitFor();
await page.waitForFunction(()=>!document.querySelector('.status'));
assert.equal(row.payload.ledger.entries.at(-1).amount,1250);
console.log('Registro rápido sincronizado');
await page.locator('.worth-link').click()
await page.getByRole('heading',{name:'Cuentas',level:1}).waitFor()
await page.getByRole('navigation').getByText('Inversiones').click()
if(process.env.INVESTMENT_FILE){
 page.on('dialog',d=>d.accept())
 await page.locator('.iv input[type=file]').setInputFiles(process.env.INVESTMENT_FILE)
 await page.locator(".iv-row, .iv [role=alert]").first().waitFor(); if(await page.locator(".iv [role=alert]").count())throw Error(await page.locator(".iv [role=alert]").first().innerText())
 await page.locator('.iv-total button').click()
 await page.locator('.iv-total button').click()
 await page.getByText('Aportaciones',{exact:true}).first().click()
 await page.locator('.iv-ring').waitFor()
 await page.getByText('Ajustar').click()
 await dialog.locator('[name=budget]').fill('500')
 await dialog.getByText('Guardar').click()
 await page.waitForFunction(()=>!document.querySelector('.status'))
 assert.equal(row.payload.ledger.investments.budget,50000)
 console.log('Importación y cambio de presupuesto correctos')
}else{
 await page.getByRole('button',{name:'Añadir activo'}).last().click()
 await page.route('**/api/cotizacion?*',route=>route.fulfill({json:{name:'Prueba',symbol:'TEST',currency:'EUR',rows:[{date:'2026-02-01',value:1800},{date:'2026-02-02',value:2000},{date:'2026-02-03',value:2500}]}}))
 await dialog.getByLabel('Nombre').fill('Activo de prueba')
 await dialog.getByLabel('ISIN o símbolo').fill('TEST')
 await dialog.getByLabel('Participaciones o unidades').fill('2')
 await dialog.getByLabel('Valor actual').fill('50')
 await dialog.getByLabel('Coste de compra').fill('40')
 await dialog.getByText('Guardar').click()
 await page.locator('.iv-row .iv-gain').click()
 assert.match(await page.locator('.iv-row .iv-gain').innerText(),/10,00/)
 await page.getByText('1D',{exact:true}).click()
 await page.locator('.iv-row .iv-gain').click()
 assert.match(await page.locator('.iv-row .iv-gain').innerText(),/25 %/)
 await page.locator('.iv-row button').first().click()
 await dialog.locator('.iv-graph svg').waitFor()
 await dialog.getByText('1M',{exact:true}).click()
 await dialog.getByText('Editar activo').click()
 await page.setViewportSize({width:340,height:550})
 await dialog.locator('.sheet-body').evaluate(el=>el.scrollTop=el.scrollHeight)
 for(const target of ['.sheet-header button','footer button']){
  const box=await dialog.locator(target).first().boundingBox()
  assert.ok(box.y>=0&&box.y+box.height<=550.5)
 }
 await page.screenshot({path:'/tmp/investment-form.png'})
 await dialog.getByText('Cancelar').click()
 await page.getByText('Registrar valoración',{exact:true}).click()
 await dialog.getByText('Guardar valoración').click()
 await page.getByText('Valoraciones diarias',{exact:false}).first().waitFor()
 await page.getByText('03/02/2026 · 25,00 €/ud.',{exact:false}).first().waitFor()
 await page.locator('.iv-total .iv-gain').click()
 assert.match(await page.locator('.iv-total .iv-gain').innerText(),/25 %/)
 await page.getByText('Aportaciones',{exact:true}).first().click()
 await page.getByText('Anotar orden',{exact:true}).click()
 await dialog.locator('[name=orderAmount]').fill('25')
 await dialog.getByText('Anotar',{exact:true}).click()
 await page.getByText('Confirmar compra',{exact:true}).click()
 await dialog.locator('[name=quantity]').fill('1')
 await dialog.getByText('Confirmar',{exact:true}).click()
 await page.getByText('Anotar orden',{exact:true}).waitFor()
 await page.getByRole('navigation').getByText('Inicio').click()
 await page.locator('.worth-link').click()
 await page.getByText('Cartera vinculada',{exact:true}).waitFor()
 await page.setViewportSize({width:390,height:844})
 console.log('Ficha y cambio de periodo verificados')
}
for(const tab of ['Plan','Resumen']) {
  await page.getByRole('navigation').getByRole('button',{name:tab,exact:true}).click();
  await page.getByRole('heading',{name:tab,exact:true,level:1}).waitFor();
}
for(const heading of ['Ritmo de gasto','Destino de los ingresos','Ingresos y gastos','Variación por categoría','Evolución del ahorro','Dónde está tu dinero']) await page.getByRole('heading',{name:heading}).waitFor();
await page.getByRole('button',{name:'% de ingresos',exact:true}).click();
await page.getByRole('button',{name:'Mes',exact:true}).click();
await page.getByRole('navigation').getByRole('button',{name:'Plan'}).click();
await page.getByRole('button',{name:'Fijar presupuesto'}).nth(1).click();
await dialog.getByLabel('Límite mensual en euros').fill('40');
await dialog.getByRole('button',{name:'Guardar'}).click();
await page.getByText('31,3 %',{exact:true}).waitFor();
await page.waitForFunction(()=>!document.querySelector('.status'));
assert.equal(row.payload.ledger.budgets[0].amount,4000);
console.log('Resumen y presupuestos verificados');
await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
await page.context().setOffline(true);
await page.reload();
await page.getByRole('heading',{name:'Inicio',exact:true}).waitFor().catch(async error=>{
  console.error('Offline reload:',await page.locator('body').innerText(),errors,failures);
  throw error;
});
await page.getByText('Café de prueba',{exact:true}).waitFor();
assert.equal(await page.getByRole('button',{name:'Nuevo gasto rápido'}).count(),0);
await page.getByRole('navigation').getByRole('button',{name:'Nuevo movimiento'}).click();
await dialog.getByLabel('Importe en euros').fill('1');
await dialog.getByLabel('Categoría',{exact:true}).selectOption({label:'Restaurantes'});
await dialog.getByLabel('Concepto').fill('Compra sin conexión');
await dialog.getByRole('button',{name:'Guardar'}).click();
await page.getByText('Compra sin conexión',{exact:true}).waitFor();
await page.context().setOffline(false);
await page.locator('.status').click().catch(()=>{});
await page.waitForFunction(()=>!document.querySelector('.status'));
assert.equal(row.payload.ledger.entries.at(-1).concept,'Compra sin conexión');
await page.getByRole('button',{name:'Ajustes',exact:true}).click();
await dialog.getByRole('heading',{name:'Doble toque con Atajos'}).waitFor();
await dialog.getByRole('button',{name:'Generar clave',exact:true}).click();
assert.equal(await dialog.getByLabel('Clave de instalación').inputValue(),'a'.repeat(64));
assert.equal(linkedAccount,payload.ledger.accounts[0].id);
await dialog.getByRole('button',{name:'Revocar clave',exact:true}).click();
await dialog.getByText('Clave revocada.',{exact:true}).waitFor();
assert.equal(linkedAccount,null);
await dialog.getByRole('button',{name:'Importar CSV',exact:true}).click();
await dialog.locator('input[type=file]').setInputFiles({
  name:'movimientos.csv',mimeType:'text/csv',buffer:Buffer.from('Fecha;Concepto;Importe;Categoría\n'+new Date().toISOString().slice(0,10)+';Prueba importación;-3,50;Restaurantes')
});
await dialog.getByRole('button',{name:'Importar 1 movimientos'}).click();
await dialog.getByRole('button',{name:'Importar CSV',exact:true}).waitFor();
await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
await page.waitForFunction(()=>!document.querySelector('.status'));
assert.equal(row.payload.ledger.entries.at(-1).amount,350);
await page.getByRole('navigation').getByRole('button',{name:'Plan'}).click();
await page.getByRole('button',{name:'Metas',exact:true}).click();
await page.getByRole('button',{name:'Nueva meta'}).click();
await dialog.getByLabel('Nombre de la meta').fill('Viaje');
await dialog.getByLabel('Importe objetivo').fill('1000');
await dialog.getByLabel('Importe ya reservado').fill('120');
await dialog.getByRole('button',{name:'Guardar'}).click();
await page.getByRole('heading',{name:'Viaje'}).waitFor();
await page.waitForFunction(()=>!document.querySelector('.status'));
assert.equal(row.payload.ledger.goals[0].saved,12000);
assert.equal(row.payload.ledger.entries.length,3);
assert.deepEqual(errors,[]);
console.log('OK: sesión, enlace rápido, movimiento, navegación, gráficos, presupuesto y guardado offline con sincronización.');
}finally{await browser.close();}
