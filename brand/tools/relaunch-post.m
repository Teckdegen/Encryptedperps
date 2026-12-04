// $ENCRYPT relaunch announcement: halftone film background, headline left, the {?} mark in a ringed seal on the right,
// and a "verify the CA" panel. Wide (1600x900 layout) and square (1080x1080 layout), both drawn at 2x.
// build: clang -fobjc-arc -framework Foundation -framework CoreText -framework CoreGraphics -framework ImageIO -framework UniformTypeIdentifiers relaunch-post.m -o relaunch-post
// usage: relaunch-post <background.jpg> <logo.png> <wide|square> <out.png>
#import <Foundation/Foundation.h>
#import <CoreText/CoreText.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

static CGFloat W, H;
static const CGFloat S = 2;

static CGColorRef rgba(CGFloat r, CGFloat g, CGFloat b, CGFloat a) {
  CGFloat c[4] = {r, g, b, a};
  CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
  CGColorRef col = CGColorCreate(cs, c);
  CGColorSpaceRelease(cs);
  return col;
}
#define HEX(h, a) rgba(((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0, a)

// draws one line; y is the baseline in layout points from the top; returns the width in layout points
static CGFloat text(CGContextRef ctx, NSString *str, NSString *font, CGFloat size, CGFloat kern, CGColorRef color, CGFloat x, CGFloat y, int align) {
  CTFontRef f = CTFontCreateWithName((__bridge CFStringRef)font, size * S, NULL);
  NSDictionary *attrs = @{(id)kCTFontAttributeName: (__bridge id)f, (id)kCTForegroundColorAttributeName: (__bridge id)color, (id)kCTKernAttributeName: @(kern * S)};
  CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)[[NSAttributedString alloc] initWithString:str attributes:attrs]);
  CGFloat w = CTLineGetTypographicBounds(line, NULL, NULL, NULL);
  if (ctx) {
    CGContextSetTextPosition(ctx, x * S - (align == 1 ? w / 2 : align == 2 ? w : 0), H - y * S);
    CTLineDraw(line, ctx);
  }
  CFRelease(line);
  CFRelease(f);
  return w / S;
}

static CGImageRef load(const char *path) {
  CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(path)], NULL);
  CGImageRef img = src ? CGImageSourceCreateImageAtIndex(src, 0, NULL) : NULL;
  if (src) CFRelease(src);
  return img;
}

// rect in layout points from the top-left, converted to the flipped bitmap
static CGRect R(CGFloat x, CGFloat y, CGFloat w, CGFloat h) { return CGRectMake(x * S, H - (y + h) * S, w * S, h * S); }

// the {?} mark in a dark seal with a dashed ring, centred at (cx, cy) in layout points
static void seal(CGContextRef ctx, CGImageRef logo, CGFloat cx, CGFloat cy, CGFloat r) {
  CGPoint c = CGPointMake(cx * S, H - cy * S);
  CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
  // soft light behind the seal
  CGFloat gl[2] = {0, 1}, gc[8] = {0.96, 0.95, 0.93, 0.10, 0.96, 0.95, 0.93, 0};
  CGGradientRef glow = CGGradientCreateWithColorComponents(cs, gc, gl, 2);
  CGContextDrawRadialGradient(ctx, glow, c, 0, c, r * 1.9 * S, 0);
  // dashed outer ring
  CGFloat dash[2] = {14 * S, 10 * S};
  CGContextSetLineDash(ctx, 0, dash, 2);
  CGContextSetLineWidth(ctx, 2.2 * S);
  CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, 0.45));
  CGContextAddArc(ctx, c.x, c.y, r * 1.22 * S, 0, 2 * M_PI, 0);
  CGContextStrokePath(ctx);
  CGContextSetLineDash(ctx, 0, NULL, 0);
  // the seal: charcoal disc with a lit edge and a shadow
  CGContextSaveGState(ctx);
  CGContextSetShadowWithColor(ctx, CGSizeMake(0, -16 * S), 46 * S, HEX(0x000000, 0.7));
  CGContextSetFillColorWithColor(ctx, HEX(0x222120, 1));
  CGContextAddArc(ctx, c.x, c.y, r * S, 0, 2 * M_PI, 0);
  CGContextFillPath(ctx);
  CGContextRestoreGState(ctx);
  CGContextSaveGState(ctx);
  CGContextAddArc(ctx, c.x, c.y, r * S, 0, 2 * M_PI, 0);
  CGContextClip(ctx);
  CGFloat sl[2] = {0, 1}, sc[8] = {1, 1, 1, 0.10, 1, 1, 1, 0};
  CGGradientRef sheen = CGGradientCreateWithColorComponents(cs, sc, sl, 2);
  CGContextDrawLinearGradient(ctx, sheen, CGPointMake(c.x, c.y + r * S), CGPointMake(c.x, c.y - r * 0.2 * S), 0);
  CGContextRestoreGState(ctx);
  CGContextSetLineWidth(ctx, 2.5 * S);
  CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, 0.28));
  CGContextAddArc(ctx, c.x, c.y, r * S, 0, 2 * M_PI, 0);
  CGContextStrokePath(ctx);
  // the mark
  CGFloat lw = r * 1.32;
  CGContextDrawImage(ctx, R(cx - lw / 2, cy - lw / 2, lw, lw), logo);
  CGGradientRelease(glow);
  CGGradientRelease(sheen);
  CGColorSpaceRelease(cs);
}

// a rounded pill with a label, returns its width
static CGFloat pill(CGContextRef ctx, NSString *label, CGFloat x, CGFloat y, int align, bool lit) {
  CGFloat tw = text(NULL, label, @"Futura-Medium", 15, 3.5, HEX(0, 1), 0, 0, 0), w = tw + 44, h = 40;
  CGFloat x0 = align == 1 ? x - w / 2 : x;
  CGPathRef p = CGPathCreateWithRoundedRect(R(x0, y, w, h), h / 2 * S, h / 2 * S, NULL);
  CGContextAddPath(ctx, p);
  CGContextSetFillColorWithColor(ctx, lit ? HEX(0xf5f2ee, 0.92) : HEX(0xf5f2ee, 0.06));
  CGContextFillPath(ctx);
  CGContextAddPath(ctx, p);
  CGContextSetLineWidth(ctx, 1.5 * S);
  CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, lit ? 0 : 0.3));
  CGContextStrokePath(ctx);
  CGPathRelease(p);
  text(ctx, label, @"Futura-Medium", 15, 3.5, lit ? HEX(0x1b1a19, 1) : HEX(0xf5f2ee, 0.9), x0 + 22, y + 26, 0);
  return w;
}

// "verify the CA" panel: top-left (x, y), width w
static void caPanel(CGContextRef ctx, CGFloat x, CGFloat y, CGFloat w) {
  CGFloat h = 150;
  CGPathRef p = CGPathCreateWithRoundedRect(R(x, y, w, h), 18 * S, 18 * S, NULL);
  CGContextAddPath(ctx, p);
  CGContextSetFillColorWithColor(ctx, HEX(0x121110, 0.55));
  CGContextFillPath(ctx);
  CGContextAddPath(ctx, p);
  CGContextSetLineWidth(ctx, 1.5 * S);
  CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, 0.22));
  CGContextStrokePath(ctx);
  CGPathRelease(p);
  // a small shield check mark
  CGFloat ix = x + 30, iy = y + 34;
  CGMutablePathRef sh = CGPathCreateMutable();
  CGPathMoveToPoint(sh, NULL, (ix + 14) * S, H - iy * S);
  CGPathAddLineToPoint(sh, NULL, (ix + 28) * S, H - (iy + 6) * S);
  CGPathAddCurveToPoint(sh, NULL, (ix + 28) * S, H - (iy + 24) * S, (ix + 22) * S, H - (iy + 32) * S, (ix + 14) * S, H - (iy + 37) * S);
  CGPathAddCurveToPoint(sh, NULL, (ix + 6) * S, H - (iy + 32) * S, ix * S, H - (iy + 24) * S, ix * S, H - (iy + 6) * S);
  CGPathCloseSubpath(sh);
  CGContextAddPath(ctx, sh);
  CGContextSetFillColorWithColor(ctx, HEX(0xf5f2ee, 0.9));
  CGContextFillPath(ctx);
  CGPathRelease(sh);
  CGContextSetStrokeColorWithColor(ctx, HEX(0x1b1a19, 1));
  CGContextSetLineWidth(ctx, 3 * S);
  CGContextSetLineCap(ctx, kCGLineCapRound);
  CGContextSetLineJoin(ctx, kCGLineJoinRound);
  CGContextMoveToPoint(ctx, (ix + 8) * S, H - (iy + 19) * S);
  CGContextAddLineToPoint(ctx, (ix + 13) * S, H - (iy + 24) * S);
  CGContextAddLineToPoint(ctx, (ix + 21) * S, H - (iy + 13) * S);
  CGContextStrokePath(ctx);

  text(ctx, @"OFFICIAL CA", @"Futura-Medium", 15, 4, HEX(0xcfc8bf, 1), x + 76, y + 46, 0);
  CGFloat lx = x + 76;
  lx += text(ctx, @"Posted first in ", @"AvenirNext-Medium", 25, 0, HEX(0xe4ddd4, 1), lx, y + 88, 0);
  text(ctx, @"t.me/encrypted_fi", @"Menlo-Bold", 23, 0, HEX(0xf5f2ee, 1), lx, y + 88, 0);
  text(ctx, @"Watch for fakes. Verify before you trade.", @"AvenirNext-Regular", 20, 0, HEX(0xf5f2ee, 0.6), x + 76, y + 122, 0);
}

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc < 5) { fprintf(stderr, "usage: relaunch-post background.jpg logo.png wide|square out.png\n"); return 1; }
    bool square = strcmp(argv[3], "square") == 0;
    CGFloat LW = square ? 1080 : 1600, LH = square ? 1080 : 900;
    W = LW * S;
    H = LH * S;
    CGImageRef frame = load(argv[1]), logo = load(argv[2]);
    if (!frame || !logo) { fprintf(stderr, "missing input\n"); return 1; }

    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGContextRef ctx = CGBitmapContextCreate(NULL, W, H, 8, 0, cs, kCGImageAlphaPremultipliedLast);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGFloat fw = CGImageGetWidth(frame), fh = CGImageGetHeight(frame), k = fmax(W / fw, H / fh);
    CGContextDrawImage(ctx, CGRectMake((W - fw * k) / 2, (H - fh * k) / 2, fw * k, fh * k), frame);
    CGContextSetFillColorWithColor(ctx, HEX(0x1b1a19, 0.30));
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    CGFloat locs[2] = {0.5, 1.0}, comps[8] = {0, 0, 0, 0, 0, 0, 0, 0.55};
    CGGradientRef vg = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
    CGContextDrawRadialGradient(ctx, vg, CGPointMake(W / 2, H / 2), 0, CGPointMake(W / 2, H / 2), fmax(W, H) * 0.62, kCGGradientDrawsAfterEndLocation);

    CGColorRef paper = HEX(0xf5f2ee, 1), mist = HEX(0xcfc8bf, 1), soft = HEX(0xe4ddd4, 1), foot = HEX(0xf5f2ee, 0.75);

    if (!square) {
      text(ctx, @"ANNOUNCEMENT   ·   $ENCRYPT", @"Futura-Medium", 20, 6, mist, 80, 196, 0);
      text(ctx, @"Same mission.", @"Didot-Italic", 104, 0, paper, 76, 312, 0);
      text(ctx, @"Stronger foundation.", @"Didot-Italic", 104, 0, paper, 76, 424, 0);
      text(ctx, @"$ENCRYPT relaunches on Montra, alongside", @"AvenirNext-Medium", 29, 0, soft, 82, 510, 0);
      text(ctx, @"our Elysium testnet. A healthier start,", @"AvenirNext-Medium", 29, 0, soft, 82, 552, 0);
      text(ctx, @"built for the long run.", @"AvenirNext-Medium", 29, 0, soft, 82, 594, 0);
      caPanel(ctx, 80, 638, 640);

      seal(ctx, logo, 1250, 408, 170);
      CGFloat gap = 14, w1 = text(NULL, @"RELAUNCH ON MONTRA", @"Futura-Medium", 15, 3.5, paper, 0, 0, 0) + 44;
      CGFloat w2 = text(NULL, @"ELYSIUM TESTNET", @"Futura-Medium", 15, 3.5, paper, 0, 0, 0) + 44;
      CGFloat px = 1250 - (w1 + gap + w2) / 2;
      pill(ctx, @"RELAUNCH ON MONTRA", px, 660, 0, true);
      pill(ctx, @"ELYSIUM TESTNET", px + w1 + gap, 660, 0, false);

      text(ctx, @"@EncryptedFi", @"Menlo-Regular", 18, 2, foot, 80, 846, 0);
      text(ctx, @"encrypted.finance", @"Menlo-Regular", 18, 2, foot, 1520, 846, 2);
    } else {
      text(ctx, @"ANNOUNCEMENT   ·   $ENCRYPT", @"Futura-Medium", 18, 6, mist, 72, 108, 0);
      seal(ctx, logo, 880, 128, 72);
      text(ctx, @"Same mission.", @"Didot-Italic", 100, 0, paper, 68, 290, 0);
      text(ctx, @"Stronger", @"Didot-Italic", 100, 0, paper, 68, 398, 0);
      text(ctx, @"foundation.", @"Didot-Italic", 100, 0, paper, 68, 506, 0);
      text(ctx, @"$ENCRYPT relaunches on Montra, alongside", @"AvenirNext-Medium", 29, 0, soft, 74, 590, 0);
      text(ctx, @"our Elysium testnet. A healthier start,", @"AvenirNext-Medium", 29, 0, soft, 74, 632, 0);
      text(ctx, @"built for the long run.", @"AvenirNext-Medium", 29, 0, soft, 74, 674, 0);
      CGFloat w1 = pill(ctx, @"RELAUNCH ON MONTRA", 72, 712, 0, true);
      pill(ctx, @"ELYSIUM TESTNET", 72 + w1 + 14, 712, 0, false);
      caPanel(ctx, 72, 784, 936);
      text(ctx, @"@EncryptedFi", @"Menlo-Regular", 17, 2, foot, 72, 1030, 0);
      text(ctx, @"encrypted.finance", @"Menlo-Regular", 17, 2, foot, 1008, 1030, 2);
    }

    CGImageRef out = CGBitmapContextCreateImage(ctx);
    CGImageDestinationRef dst = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[4])], (__bridge CFStringRef)UTTypePNG.identifier, 1, NULL);
    CGImageDestinationAddImage(dst, out, NULL);
    bool ok = CGImageDestinationFinalize(dst);
    printf("%s\n", ok ? "ok" : "failed");
    return ok ? 0 : 1;
  }
}
