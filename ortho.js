// The photo is georeferenced in the same local east/south metres as the lidar.
const SunfieldOrtho = (() => {
  const data = SunfieldOrthoData, tileSize = 256, stride = tileSize + 1;
  const image = new Image(), pages = new Map();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = stride;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  let ready = false;
  function load() {
    image.src = 'data:image/jpeg;base64,' + data.jpeg;
    return image.decode().then(() => {
      if (image.naturalWidth !== data.size || image.naturalHeight !== data.size) throw Error('Invalid aerial image size');
      ready = true;
    });
  }
  // Read small mipmapped patches on demand. Keep the full photograph available
  // for a house-scale view without a second full-size RGBA copy in JS memory.
  function sampler(pixelsPerMetre) {
    if (!ready) return null;
    const level = Math.max(0, Math.min(5, Math.round(Math.log2(1 / (data.step * pixelsPerMetre)))));
    const factor = 2 ** level, inv = 1 / (factor * data.step);
    let current = -1, pixels;
    return (x,y,rgb) => {
      const u = (x - data.west) * inv - .5, v = (y - data.north) * inv - .5;
      if (u < 0 || v < 0 || (u + 1) * factor >= data.size || (v + 1) * factor >= data.size) return false;
      const col = Math.floor(u), row = Math.floor(v), tx = col >> 8, ty = row >> 8;
      const key = level * 1024 + ty * 32 + tx;
      if (current !== key) {
        current = key;
        pixels = pages.get(key);
        if (!pixels) {
          ctx.clearRect(0,0,stride,stride);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'medium';
          ctx.drawImage(image,tx*tileSize*factor,ty*tileSize*factor,stride*factor,stride*factor,0,0,stride,stride);
          pixels = ctx.getImageData(0,0,stride,stride).data;
          if (pages.size >= 96) pages.delete(pages.keys().next().value);
        } else pages.delete(key);
        pages.set(key,pixels);
      }
      const i = 4 * ((row & 255) * stride + (col & 255));
      const fx = u-col, fy = v-row, a = (1-fx)*(1-fy), b = fx*(1-fy), c = (1-fx)*fy, d = fx*fy;
      for (let channel=0;channel<3;channel++) {
        const j=i+channel, k=j+4*stride;
        rgb[channel]=a*pixels[j]+b*pixels[j+4]+c*pixels[k]+d*pixels[k+4];
      }
      return true;
    };
  }
  return {load, sampler, image, ready:()=>ready};
})();
