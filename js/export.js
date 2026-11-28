/**
 * High-Resolution HTML5 Canvas Photobooth Strip Exporter
 * Renders 8 Handcrafted Border Styles, Duo Split Frames with Transforms,
 * 16 SVG Stickers, Typography & Ink Switchers, and Mobile Web Share API.
 */

class PhotoboothExporter {
  constructor() {
    this.svgImageCache = new Map();
  }

  async loadSvgImage(svgString) {
    if (this.svgImageCache.has(svgString)) {
      return this.svgImageCache.get(svgString);
    }

    return new Promise((resolve, reject) => {
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        this.svgImageCache.set(svgString, img);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to load SVG into image'));
      };
      img.src = url;
    });
  }

  /**
   * Render the complete photobooth strip to high-DPI canvas
   */
  async renderStrip({
    photos,             // Array of 4 user photo dataURLs or blob URLs
    mode,               // 'solo' or 'together'
    togetherPhotos,     // Array of 4 partner photo dataURLs or blob URLs
    frameStyle = 'classic',
    stickers = [],
    caption = 'you & me always',
    fontFamily = 'Caveat',
    inkColor = '#5A3E42',
    dateText = '',
    domStripRect = null
  }) {
    // 1. Single Source of Truth Geometry: Canonical 800 x 2200, exported at 2x Retina 1600 x 4400
    const CANONICAL_W = 800;
    const CANONICAL_H = 2200;
    const RETINA_SCALE = 2;

    const canvas = document.createElement('canvas');
    canvas.width = CANONICAL_W * RETINA_SCALE;   // 1600
    canvas.height = CANONICAL_H * RETINA_SCALE; // 4400
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Scale drawing context to Retina resolution so all drawing uses 800 x 2200 coordinates
    ctx.scale(RETINA_SCALE, RETINA_SCALE);

    const W = CANONICAL_W;
    const H = CANONICAL_H;

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    // 1. Draw One of 8 Border Frame Designs
    this.drawFrameBackground(ctx, W, H, frameStyle);

    // 2. Strict Mathematical Geometry for 4 Photo Slots
    // W=800, marginSide=48, slotW=704 (48 + 704 + 48 = 800)
    // H=2200, marginTop=56, slotH=440, gap=28 -> 4*440 + 3*28 + 56 = 1900, footer=300
    const marginSide = 48;
    const marginTop = 56;
    const slotGap = 28;
    const slotW = 704;
    const slotH = 440;
    const photoRadius = 14;

    // 3. Draw Photos
    for (let i = 0; i < 4; i++) {
      const slotY = marginTop + i * (slotH + slotGap);

      if (mode === 'together') {
        const gap = 14;
        const halfW = (slotW - gap) / 2; // 345

        // User Photo (Left)
        const userImgData = photos && photos[i];
        if (userImgData) {
          const userImg = await this.loadImage(userImgData);
          this.drawRoundedImage(ctx, userImg, marginSide, slotY, halfW, slotH, photoRadius);
        } else {
          this.drawSlotEmptyState(ctx, marginSide, slotY, halfW, slotH, photoRadius, `Pose ${i + 1}`);
        }

        // Partner Photo (Right)
        const partnerImgData = togetherPhotos && togetherPhotos[i];
        if (partnerImgData) {
          const partnerImg = await this.loadImage(partnerImgData);
          this.drawRoundedImage(ctx, partnerImg, marginSide + halfW + gap, slotY, halfW, slotH, photoRadius);
        } else {
          this.drawSlotEmptyState(ctx, marginSide + halfW + gap, slotY, halfW, slotH, photoRadius, 'Partner');
        }

        // Center seam (at exact x=400)
        ctx.save();
        ctx.strokeStyle = '#E8BDC4';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        const seamX = marginSide + halfW + gap / 2;
        ctx.beginPath();
        ctx.moveTo(seamX, slotY + 10);
        ctx.lineTo(seamX, slotY + slotH - 10);
        ctx.stroke();
        ctx.restore();

      } else {
        // Classic Solo Full Slot
        const imgData = photos && photos[i];
        if (imgData) {
          const img = await this.loadImage(imgData);
          this.drawRoundedImage(ctx, img, marginSide, slotY, slotW, slotH, photoRadius);
        } else {
          this.drawSlotEmptyState(ctx, marginSide, slotY, slotW, slotH, photoRadius, `Pose ${i + 1}`);
        }
      }

      // Slot border line
      ctx.save();
      ctx.strokeStyle = frameStyle === 'film' ? '#FFF5F8' : '#D9AAB3';
      ctx.lineWidth = 2.5;
      this.roundedRectPath(ctx, marginSide, slotY, slotW, slotH, photoRadius);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Draw Footer (Typography & Ink)
    const footerY = 1900;
    this.drawFooter(ctx, W, H, footerY, caption, dateText, fontFamily, inkColor, frameStyle);

    // 5. Draw Stickers with 1:1 DOM scale and rotation mapping
    if (stickers && stickers.length > 0) {
      const domW = domStripRect ? domStripRect.width : 340;
      const scaleFactor = W / domW;

      for (const sticker of stickers) {
        try {
          const img = await this.loadSvgImage(sticker.svg);
          const stickerScale = sticker.scale || 1;
          const stickerCanvasW = sticker.width * scaleFactor * stickerScale;
          const stickerCanvasH = sticker.height * scaleFactor * stickerScale;

          const stickerCanvasX = (sticker.xPercent * W) + (stickerCanvasW / 2);
          const stickerCanvasY = (sticker.yPercent * H) + (stickerCanvasH / 2);

          ctx.save();
          ctx.translate(stickerCanvasX, stickerCanvasY);
          ctx.rotate(((sticker.rotation || 0) * Math.PI) / 180);
          ctx.drawImage(
            img,
            -stickerCanvasW / 2,
            -stickerCanvasH / 2,
            stickerCanvasW,
            stickerCanvasH
          );
          ctx.restore();
        } catch (e) {
          console.warn('Could not draw sticker on canvas', sticker.name, e);
        }
      }
    }

    // Convert to Blob, File, and Object URL
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
    const blobUrl = blob ? URL.createObjectURL(blob) : '';
    const safeCaption = (caption || 'our-photobooth').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const filename = `${safeCaption || 'couples'}-photobooth-strip.png`;
    const file = blob ? new File([blob], filename, { type: 'image/png' }) : null;

    return {
      canvas,
      blob,
      blobUrl,
      file,
      filename
    };
  }

  /**
   * Draw 8 Bespoke Border Frame Designs
   */
  drawFrameBackground(ctx, W, H, frameStyle) {
    switch (frameStyle) {
      case 'gingham':
        // 2. Baby Pink Gingham
        ctx.fillStyle = '#FFF5F8';
        ctx.fillRect(0, 0, W, H);
        const cellSize = 44;
        ctx.fillStyle = 'rgba(255, 209, 220, 0.55)';
        for (let y = 0; y < H; y += cellSize) {
          for (let x = 0; x < W; x += cellSize) {
            if ((Math.floor(x / cellSize) + Math.floor(y / cellSize)) % 2 === 0) {
              ctx.fillRect(x, y, cellSize, cellSize);
            }
          }
        }
        ctx.fillStyle = 'rgba(248, 187, 208, 0.4)';
        for (let y = 0; y < H; y += cellSize * 2) {
          ctx.fillRect(0, y, W, cellSize);
        }
        for (let x = 0; x < W; x += cellSize * 2) {
          ctx.fillRect(x, 0, cellSize, H);
        }
        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 5;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.strokeRect(18, 18, W - 36, H - 36);
        break;

      case 'polkadot':
        // 3. Soft Berry Polka Dot
        ctx.fillStyle = '#FFFDFE';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#FFFFFF';
        this.roundedRectPath(ctx, 35, 35, W - 70, H - 70, 16);
        ctx.fill();

        ctx.fillStyle = '#D85A67';
        const dotSpacing = 48;
        // Border perimeter dots
        for (let x = 20; x < W; x += dotSpacing) {
          this.drawOrganicDot(ctx, x, 18, 5);
          this.drawOrganicDot(ctx, x, H - 18, 5);
        }
        for (let y = 20; y < H; y += dotSpacing) {
          this.drawOrganicDot(ctx, 18, y, 5);
          this.drawOrganicDot(ctx, W - 18, y, 5);
        }
        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 3;
        ctx.strokeRect(34, 34, W - 68, H - 68);
        break;

      case 'lace':
        // 4. Coquette Scalloped Lace
        ctx.fillStyle = '#FFF0F4';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#FFFFFF';
        this.roundedRectPath(ctx, 40, 40, W - 80, H - 80, 20);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#E8BDC4';
        ctx.lineWidth = 2;
        const scallopR = 12;

        for (let x = 40; x < W - 40; x += scallopR * 2) {
          ctx.beginPath();
          ctx.arc(x + scallopR, 40, scallopR, Math.PI, 0);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x + scallopR, H - 40, scallopR, 0, Math.PI);
          ctx.fill();
          ctx.stroke();
        }
        for (let y = 40; y < H - 40; y += scallopR * 2) {
          ctx.beginPath();
          ctx.arc(40, y + scallopR, scallopR, Math.PI * 0.5, Math.PI * 1.5);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(W - 40, y + scallopR, scallopR, Math.PI * 1.5, Math.PI * 0.5);
          ctx.fill();
          ctx.stroke();
        }

        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        this.roundedRectPath(ctx, 48, 48, W - 96, H - 96, 12);
        ctx.stroke();
        ctx.setLineDash([]);
        break;

      case 'ribbon':
        // 5. Satin Ribbon Weave (Over-Under Braided Satin Rails + Corner Coquette Bows)
        ctx.fillStyle = '#FFF8FA';
        ctx.fillRect(0, 0, W, H);

        // Delicate inner white paper panel
        ctx.fillStyle = '#FFFFFF';
        this.roundedRectPath(ctx, 43, 24, W - 86, H - 48, 12);
        ctx.fill();
        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Subtle inner blush silk running stitch inside frame edge
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 143, 177, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([8, 6]);
        this.roundedRectPath(ctx, 46, 27, W - 92, H - 54, 10);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Top & bottom satin ribbon accent bands
        ctx.save();
        ctx.fillStyle = '#FFD1DC';
        this.roundedRectPath(ctx, 48, 8, W - 96, 12, 6);
        ctx.fill();
        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        this.roundedRectPath(ctx, 48, H - 20, W - 96, 12, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Woven braided satin rails on left and right margins
        this.drawWovenRibbonRail(ctx, 7, 22, 32, H - 44, true);
        this.drawWovenRibbonRail(ctx, W - 39, 22, 32, H - 44, false);

        // Hand-sketched corner coquette bows tying off both woven rails
        this.drawMiniCoquetteBow(ctx, 24, 28, 0.65);
        this.drawMiniCoquetteBow(ctx, W - 24, 28, 0.65);
        this.drawMiniCoquetteBow(ctx, 24, H - 28, 0.68);
        this.drawMiniCoquetteBow(ctx, W - 24, H - 28, 0.68);
        break;

      case 'airmail':
        // 6. Vintage Air-Mail Love Letter (Full 4-Sided Border + Postmark & Love Stamp)
        ctx.fillStyle = '#FFFDF8';
        ctx.fillRect(0, 0, W, H);

        // Seamless 45-deg alternating Berry Red, Cream & Vintage Postal Blue border stripes across full perimeter
        ctx.save();
        const stripeW = 18;
        const stripeCycle = 64;
        for (let i = -H; i < W + H; i += stripeCycle) {
          // Soft Berry Red stripe
          ctx.fillStyle = '#D85A67';
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + stripeW, 0);
          ctx.lineTo(i - H + stripeW, H);
          ctx.lineTo(i - H, H);
          ctx.closePath();
          ctx.fill();

          // Vintage Air-Mail Slate Blue stripe
          const blueStart = i + stripeCycle / 2;
          ctx.fillStyle = '#7393B3';
          ctx.beginPath();
          ctx.moveTo(blueStart, 0);
          ctx.lineTo(blueStart + stripeW, 0);
          ctx.lineTo(blueStart - H + stripeW, H);
          ctx.lineTo(blueStart - H, H);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Crisp Vintage Cream Letter Paper Card inside perimeter ring
        ctx.fillStyle = '#FFFDF8';
        this.roundedRectPath(ctx, 24, 24, W - 48, H - 48, 8);
        ctx.fill();

        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 2.4;
        this.roundedRectPath(ctx, 24, 24, W - 48, H - 48, 8);
        ctx.stroke();

        // Delicate inner postal hairline rule
        ctx.save();
        ctx.strokeStyle = 'rgba(115, 147, 179, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        this.roundedRectPath(ctx, 32, 32, W - 64, H - 64, 5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Bottom corner postmark & perforated coquette postage stamp in footer zone
        this.drawAirMailFooterStamps(ctx, W, H);
        break;

      case 'watercolor':
        // 7. Blush Watercolor Wash
        const washGrad = ctx.createLinearGradient(0, 0, W, H);
        washGrad.addColorStop(0, '#FFF5F8');
        washGrad.addColorStop(0.3, '#FFE4EB');
        washGrad.addColorStop(0.7, '#FFD4DE');
        washGrad.addColorStop(1, '#FFF0F5');
        ctx.fillStyle = washGrad;
        ctx.fillRect(0, 0, W, H);

        // Soft cloud overlay
        const washRad = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W);
        washRad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        washRad.addColorStop(0.8, 'rgba(255, 230, 238, 0.4)');
        washRad.addColorStop(1, 'rgba(216, 90, 103, 0.15)');
        ctx.fillStyle = washRad;
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = '#D85A67';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        this.roundedRectPath(ctx, 22, 22, W - 44, H - 44, 16);
        ctx.stroke();
        ctx.setLineDash([]);
        break;

      case 'film':
        // 8. Warm Cocoa Film Strip
        ctx.fillStyle = '#5A3E42';
        ctx.fillRect(0, 0, W, H);

        // Sprocket holes down left and right
        ctx.fillStyle = '#FFF9FB';
        const sprockH = 24;
        const sprockW = 16;
        const sprockGap = 42;
        for (let y = 30; y < H - 30; y += sprockGap) {
          this.roundedRectPath(ctx, 16, y, sprockW, sprockH, 4);
          ctx.fill();
          this.roundedRectPath(ctx, W - 32, y, sprockW, sprockH, 4);
          ctx.fill();
        }

        // Inner warm cream panel
        ctx.fillStyle = '#FFF8FA';
        this.roundedRectPath(ctx, 46, 26, W - 92, H - 52, 10);
        ctx.fill();
        break;

      case 'classic':
      default:
        // 1. Milky Cream Classic
        ctx.fillStyle = '#FFFDFE';
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = '#5A3E42';
        ctx.lineWidth = 3;
        this.roundedRectPath(ctx, 18, 18, W - 36, H - 36, 12);
        ctx.stroke();

        ctx.strokeStyle = '#FFD1DC';
        ctx.lineWidth = 2;
        this.roundedRectPath(ctx, 26, 26, W - 52, H - 52, 8);
        ctx.stroke();
        break;
    }
  }

  drawOrganicDot(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Draw vertical interlaced 3D over-under satin ribbon weave rail
   */
  drawWovenRibbonRail(ctx, rx, ry, rw, rh, eyeletsOnRight = true) {
    ctx.save();
    ctx.fillStyle = '#FFEBF0';
    this.roundedRectPath(ctx, rx, ry, rw, rh, 10);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    this.roundedRectPath(ctx, rx, ry, rw, rh, 10);
    ctx.clip();

    const drawRibbonBand = (x1, y1, x2, y2, fill, sheen) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(90, 62, 66, 0.16)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 1.5);
      ctx.lineTo(x2, y2 + 1.5);
      ctx.stroke();

      ctx.strokeStyle = '#5A3E42';
      ctx.lineWidth = 12.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = fill;
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = sheen;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    };

    const step = 48;
    const xL = rx + 5;
    const xR = rx + rw - 5;

    for (let y = ry - step; y < ry + rh + step; y += step) {
      const midY = y + step / 2;
      const botY = y + step;

      drawRibbonBand(xL, y, xR, midY, '#FFD1DC', '#FFF7FA');
      drawRibbonBand(xR, y, xL, midY, '#F49BB0', '#FFE4EC');

      drawRibbonBand(xL, midY, xR, botY, '#F49BB0', '#FFE4EC');
      drawRibbonBand(xR, midY, xL, botY, '#FFD1DC', '#FFF7FA');
    }

    ctx.restore();

    ctx.strokeStyle = '#5A3E42';
    ctx.lineWidth = 1.6;
    this.roundedRectPath(ctx, rx, ry, rw, rh, 10);
    ctx.stroke();

    const eyeletX = eyeletsOnRight ? rx + rw : rx;
    for (let y = ry + 12; y < ry + rh - 10; y += step / 2) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#5A3E42';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(eyeletX, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw dainty hand-sketched coquette satin bow
   */
  drawMiniCoquetteBow(ctx, cx, cy, scale = 0.75) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5A3E42';
    ctx.lineWidth = 2.2;

    ctx.fillStyle = '#FFCCD7';
    ctx.beginPath();
    ctx.moveTo(-4, 4);
    ctx.bezierCurveTo(-10, 14, -18, 24, -22, 30);
    ctx.lineTo(-14, 27);
    ctx.lineTo(-10, 32);
    ctx.bezierCurveTo(-6, 22, -2, 12, -1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.bezierCurveTo(10, 14, 18, 24, 22, 30);
    ctx.lineTo(14, 27);
    ctx.lineTo(10, 32);
    ctx.bezierCurveTo(6, 22, 2, 12, 1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFD1DC';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-16, -18, -32, -14, -30, 0);
    ctx.bezierCurveTo(-28, 12, -12, 12, 0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(16, -18, 32, -14, 30, 0);
    ctx.bezierCurveTo(28, 12, 12, 12, 0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FFF8FA';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.quadraticCurveTo(-18, -8, -22, -2);
    ctx.moveTo(8, -3);
    ctx.quadraticCurveTo(18, -8, 22, -2);
    ctx.stroke();

    ctx.fillStyle = '#D85A67';
    ctx.strokeStyle = '#5A3E42';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 5.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draw vintage Par Avion postmark & perforated coquette love stamp in Air-Mail footer
   */
  drawAirMailFooterStamps(ctx, W, H) {
    ctx.save();
    const pmX = 128;
    const pmY = H - 102;
    ctx.strokeStyle = 'rgba(115, 147, 179, 0.72)';
    ctx.fillStyle = 'rgba(115, 147, 179, 0.8)';
    ctx.lineCap = 'round';

    ctx.lineWidth = 1.8;
    for (let k = -1; k <= 2; k++) {
      const ly = pmY + k * 9 - 4;
      ctx.beginPath();
      ctx.moveTo(46, ly);
      ctx.bezierCurveTo(60, ly - 5, 72, ly + 5, 86, ly);
      ctx.stroke();
    }

    ctx.translate(pmX, pmY);
    ctx.rotate(-0.16);

    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = 'bold 10px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAR AVION', 0, -32);
    ctx.fillText('AIR MAIL', 0, 32);

    ctx.fillStyle = 'rgba(216, 90, 103, 0.78)';
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.bezierCurveTo(-5, -10, -14, -5, -11, 3);
    ctx.bezierCurveTo(-8, 9, 0, 14, 0, 14);
    ctx.bezierCurveTo(0, 14, 8, 9, 11, 3);
    ctx.bezierCurveTo(14, -5, 5, -10, 0, -3);
    ctx.fill();
    ctx.restore();

    ctx.save();
    const sx = W - 134;
    const sy = H - 152;
    const sw = 84;
    const sh = 98;
    const toothR = 5;

    ctx.translate(sx + sw / 2, sy + sh / 2);
    ctx.rotate(0.06);
    ctx.translate(-sw / 2, -sh / 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#5A3E42';
    ctx.lineWidth = 1.5;
    ctx.fillRect(0, 0, sw, sh);
    ctx.strokeRect(0, 0, sw, sh);

    ctx.fillStyle = '#FFFDF8';
    for (let x = 8; x <= sw - 8; x += 12) {
      this.drawOrganicDot(ctx, x, 0, toothR * 0.65);
      this.drawOrganicDot(ctx, x, sh, toothR * 0.65);
    }
    for (let y = 10; y <= sh - 10; y += 12) {
      this.drawOrganicDot(ctx, 0, y, toothR * 0.65);
      this.drawOrganicDot(ctx, sw, y, toothR * 0.65);
    }

    ctx.fillStyle = '#FFEBF0';
    ctx.fillRect(9, 9, sw - 18, sh - 18);
    ctx.strokeStyle = '#D85A67';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(9, 9, sw - 18, sh - 18);

    ctx.fillStyle = '#D85A67';
    ctx.font = 'bold 10px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AIR MAIL', sw / 2, 23);

    this.drawMiniWhiteRose(ctx, sw / 2, 54, 15);

    ctx.fillStyle = '#5A3E42';
    ctx.font = 'bold 9px Nunito, sans-serif';
    ctx.fillText('WITH LOVE', sw / 2, 82);
    ctx.restore();
  }

  drawFooter(ctx, W, H, footerY, caption, dateText, fontFamily = 'Caveat', inkColor = '#5A3E42', frameStyle = 'classic') {
    const cx = W / 2;

    // Divider bar
    ctx.save();
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';

    const divW = 180;
    ctx.beginPath();
    ctx.moveTo(cx - divW, footerY + 30);
    ctx.bezierCurveTo(cx - divW * 0.5, footerY + 25, cx - divW * 0.2, footerY + 35, cx - 25, footerY + 30);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 25, footerY + 30);
    ctx.bezierCurveTo(cx + divW * 0.2, footerY + 35, cx + divW * 0.5, footerY + 25, cx + divW, footerY + 30);
    ctx.stroke();

    // Center White Rose on divider
    this.drawMiniWhiteRose(ctx, cx, footerY + 30, 14);
    ctx.restore();

    // Editable Caption with selected font & ink
    ctx.save();
    ctx.fillStyle = inkColor;
    const fontName = fontFamily || 'Caveat';
    ctx.font = `bold 56px "${fontName}", cursive, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = caption || 'mohar & gungun forever';
    ctx.fillText(text, cx, footerY + 110);

    // Date stamp
    ctx.font = '24px Nunito, sans-serif';
    ctx.fillStyle = inkColor === '#5A3E42' ? '#8A686D' : inkColor;
    ctx.letterSpacing = '2px';
    const date = dateText || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    ctx.fillText(`• ${date} •`, cx, footerY + 175);

    ctx.font = '16px Nunito, sans-serif';
    ctx.fillStyle = '#BCA3A7';
    ctx.fillText('made by mohar with love for gungun <3', cx, footerY + 230);
    ctx.restore();
  }

  drawMiniWhiteRose(ctx, cx, cy, size = 12) {
    ctx.save();
    ctx.translate(cx, cy);
    // Sage sepal
    ctx.fillStyle = '#B8C9B0';
    ctx.strokeStyle = '#5A3E42';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, size * 0.4, size * 0.9, size * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outer white petals
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mid ivory layer
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner blush center & swirl
    ctx.fillStyle = '#F7E6EA';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -size * 0.05, size * 0.15, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  drawMiniHeart(ctx, cx, cy, size) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.3);
    ctx.bezierCurveTo(-size * 0.6, -size * 0.4, -size, size * 0.1, 0, size);
    ctx.bezierCurveTo(size, size * 0.1, size * 0.6, -size * 0.4, 0, size * 0.3);
    ctx.fill();
    ctx.restore();
  }

  drawRoundedImage(ctx, img, dx, dy, dw, dh, r) {
    ctx.save();
    this.roundedRectPath(ctx, dx, dy, dw, dh, r);
    ctx.clip();

    const crop = PhotoboothCamera.calculateCrop(img.width, img.height, dw, dh);
    ctx.drawImage(img, crop.sx, crop.sy, crop.sWidth, crop.sHeight, dx, dy, dw, dh);
    ctx.restore();
  }

  drawSlotEmptyState(ctx, dx, dy, dw, dh, r, label) {
    ctx.save();
    this.roundedRectPath(ctx, dx, dy, dw, dh, r);
    ctx.clip();

    ctx.fillStyle = '#FFF5F7';
    ctx.fillRect(dx, dy, dw, dh);

    ctx.strokeStyle = '#E2B8BF';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(dx + 10, dy + 10, dw - 20, dh - 20);
    ctx.setLineDash([]);

    ctx.fillStyle = '#5A3E42';
    ctx.font = '32px Caveat, cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, dx + dw / 2, dy + dh / 2);
    ctx.restore();
  }

  roundedRectPath(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.arcTo(x + width, y, x + width, y + radius, radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
    ctx.lineTo(x + radius, y + height);
    ctx.arcTo(x, y + height, x, y + height - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }

  loadImage(src) {
    if (src instanceof HTMLImageElement && src.complete && src.naturalWidth > 0) {
      return Promise.resolve(src);
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image for canvas export'));
      img.src = typeof src === 'string' ? src : (src && src.src ? src.src : src);
    });
  }

  async shareOrDownload(param, filename = 'couples-photobooth-strip.png') {
    // Supports either an export result object { file, blob, blobUrl, filename } or a canvas element
    let file = null;
    let blob = null;
    let blobUrl = '';
    let name = filename;

    if (param && param.canvas) {
      file = param.file;
      blob = param.blob;
      blobUrl = param.blobUrl;
      name = param.filename || filename;
    } else if (param instanceof HTMLCanvasElement) {
      blob = await new Promise(res => param.toBlob(res, 'image/png', 1.0));
      if (blob) {
        file = new File([blob], filename, { type: 'image/png' });
        blobUrl = URL.createObjectURL(blob);
      }
    } else if (param && param.blob) {
      blob = param.blob;
      file = param.file || new File([blob], filename, { type: 'image/png' });
      blobUrl = param.blobUrl || URL.createObjectURL(blob);
    }

    if (!blob && !blobUrl && !file) return false;

    // 1. On Mobile Devices: Use Native Web Share API with File
    if (navigator.canShare && file) {
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'Our Couples Photobooth Strip',
            text: 'made by mohar with love for gungun <3'
          });
          return true;
        } catch (err) {
          if (err.name === 'AbortError') return false;
          console.warn('Web Share failed, falling back to download:', err);
        }
      }
    }

    // 2. Direct Blob URL Download fallback
    const downloadUrl = blobUrl || URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }
}

window.PhotoboothExporter = PhotoboothExporter;
