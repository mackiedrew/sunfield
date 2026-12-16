// A narrow Mapbox Vector Tile reader. Geometry stays in tile coordinates until the map draws it.
const SunfieldTiles = (() => {
  const utf8 = new TextDecoder();
  class Reader {
    constructor(bytes) { this.bytes = bytes; this.at = 0; this.end = bytes.length; }
    uint() {
      let value = 0, multiplier = 1, byte;
      do {
        if (this.at >= this.end || multiplier > 2**63) throw new Error('Invalid vector tile');
        byte = this.bytes[this.at++];
        value += (byte & 127) * multiplier;
        multiplier *= 128;
      } while (byte & 128);
      return value;
    }
    block() {
      const size = this.uint(), start = this.at;
      this.at += size;
      if (this.at > this.end) throw new Error('Incomplete vector tile');
      return this.bytes.subarray(start,this.at);
    }
    string() { return utf8.decode(this.block()); }
    skip(wire) {
      if (wire === 0) this.uint();
      else if (wire === 2) this.block();
      else if (wire === 1) this.at += 8;
      else if (wire === 5) this.at += 4;
      else throw new Error('Unknown vector field');
    }
  }
  function fields(r, read) {
    while (r.at < r.end) {
      const tag = r.uint(), wire = tag & 7;
      if (!read(tag >> 3, wire)) r.skip(wire);
    }
  }
  function decodeValue(bytes) {
    const r = new Reader(bytes);
    const tag = r.uint() >> 3;
    if (tag === 1) return r.string();
    if (tag === 2 || tag === 3) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return tag === 2 ? view.getFloat32(r.at,true) : view.getFloat64(r.at,true);
    }
    const n = r.uint();
    return tag === 6 ? (n % 2 ? -(n+1)/2 : n/2) : n;
  }
  const useful = new Set(['building','transportation','transportation_name','water','waterway','landuse','landcover','park','place','poi']);
  const needed = new Set(['name','name:en','class','subclass','render_height','render_min_height','brunnel','rank']);
  function feature(bytes, keys, values) {
    const r = new Reader(bytes), props = {}, paths = [];
    let type, minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    fields(r,(field) => {
      if (field === 2) {
        const tags = new Reader(r.block());
        while (tags.at < tags.end) {
          const k = keys[tags.uint()], v = values[tags.uint()];
          if (needed.has(k)) props[k] = v;
        }
      } else if (field === 3) type = r.uint();
      else if (field === 4) {
        const g = new Reader(r.block());
        let x=0,y=0,path;
        while (g.at < g.end) {
          const command=g.uint(),op=command&7,count=Math.floor(command/8);
          if (op===7) continue;
          if (op!==1 && op!==2) throw new Error('Invalid geometry');
          for (let i=0;i<count;i++) {
            if (op===1) { path=[];paths.push(path); }
            const dx=g.uint(),dy=g.uint();
            x+= dx%2 ? -(dx+1)/2 : dx/2;
            y+= dy%2 ? -(dy+1)/2 : dy/2;
            path.push([x,y]);
            minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
          }
        }
      } else return false;
      return true;
    });
    return {p:props,paths,type,box:[minX,minY,maxX,maxY]};
  }
  function parse(bytes) {
    const tile={}, root=new Reader(bytes);
    fields(root,(field) => {
      if (field!==3) return false;
      const layer=new Reader(root.block()),features=[],keys=[],values=[];
      let name,extent=4096;
      fields(layer,(f) => {
        if (f===1) name=layer.string();
        else if (f===2) features.push(layer.block());
        else if (f===3) keys.push(layer.string());
        else if (f===4) values.push(decodeValue(layer.block()));
        else if (f===5) extent=layer.uint();
        else return false;
        return true;
      });
      if (useful.has(name)) tile[name]={extent,features:features.map(b=>feature(b,keys,values))};
      return true;
    });
    return tile;
  }
  let templatePromise;
  async function tileTemplate() {
    if (!templatePromise) templatePromise=fetch('https://tiles.openfreemap.org/planet',{signal:AbortSignal.timeout(12000)})
      .then(r=>{ if (!r.ok) throw new Error('Tile catalogue unavailable');return r.json(); })
      .then(data=>data.tiles[0]).catch(e=>{templatePromise=null;throw e;});
    return templatePromise;
  }
  const localLoads=new Map();
  function receive(key,encoded) {
    localLoads.get(key)?.(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
  }
  async function load(z,x,y) {
    if (z===14 && x>=4792 && x<=4794 && y>=5860 && y<=5862) {
      const key=[z,x,y].join('-');
      const bytes=await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        localLoads.set(key,resolve);
        script.src='assets/'+key+'.js';
        script.onerror=()=>{localLoads.delete(key);script.remove();reject(new Error('Bundled tile unavailable'));};
        script.onload=()=>{localLoads.delete(key);script.remove();};
        document.head.append(script);
      });
      return parse(bytes);
    }
    const url=(await tileTemplate()).replace('{z}',z).replace('{x}',x).replace('{y}',y);
    const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('Map tile unavailable');
    return parse(new Uint8Array(await response.arrayBuffer()));
  }
  return {parse,load,receive};
})();
if (typeof module !== 'undefined') module.exports=SunfieldTiles;
