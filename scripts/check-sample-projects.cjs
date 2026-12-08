const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ts=require('typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {createSampleProject,SAMPLE_DETAILS}=require(path.resolve(__dirname,'../src/features/home/sampleProjects.ts'));
const {sanitizeProjects}=require(path.resolve(__dirname,'../src/storage/persistence.ts'));
const {projectToJson,designFrameToSvg,compositionFrameToSvg}=require(path.resolve(__dirname,'../src/domain/export/svg.ts'));
const names=new Set();
for(const spec of SAMPLE_DETAILS){
  const p=createSampleProject(spec.kind);
  assert.equal(p.name,spec.name);
  assert.ok(!names.has(p.name));names.add(p.name);
  assert.equal(p.design.layers.filter(l=>l.type==='frame'&&!l.parentId).length,3);
  assert.equal(p.compositions.length,3);
  const ids=new Set(p.design.layers.map(l=>l.id));
  assert.equal(ids.size,p.design.layers.length,'no duplicate layer IDs');
  for(const layer of p.design.layers){
    assert.ok(!layer.parentId||ids.has(layer.parentId),'every layer parent exists');
    assert.ok(Number.isFinite(layer.width)&&Number.isFinite(layer.height));
  }
  assert.ok(p.design.layers.filter(l=>l.type==='text').length>=4);
  assert.equal(sanitizeProjects([p]).length,1,'project passes persistence validation');
  assert.equal(sanitizeProjects(JSON.parse(projectToJson(p)).projects).length,1,'backup roundtrip');
  for(const comp of p.compositions) {
    assert.ok(designFrameToSvg(p.design,comp.sourceFrameId)?.includes('<svg'));
    assert.ok(compositionFrameToSvg(p,comp,1).includes('<svg'));
  }
  if(spec.kind==='components'){
    const main=p.design.layers.find(l=>l.component?.kind==='main');
    const instance=p.design.layers.find(l=>l.component?.kind==='instance');
    assert.ok(main&&instance&&instance.component.sourceId===main.id,'linked instance is real');
    assert.ok(instance.component.layerIds[main.id]===instance.id);
  }
  if(spec.kind==='motion'){
    const animated=p.compositions.flatMap(c=>c.layers).filter(l=>l.properties.some(t=>t.keyframes.length>=3));
    assert.ok(animated.length>=3,'multiple editable keyframed tracks');
    assert.ok(p.compositions.flatMap(c=>c.layers).some(l=>l.effects?.shadow));
  }
}
console.log('Portfolio templates: three editable, exportable, persistent projects with real components and motion tracks');
