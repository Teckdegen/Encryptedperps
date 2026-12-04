// Announcement card in the house style: dark gradient, logo tile header, thin headline,
// author line, and a rounded card holding a raymarched ASCII coin.
//   ascii-post <logo.png> <wide|square> <out.png>
#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <CoreText/CoreText.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#include <math.h>

static CGContextRef C;
static CGFloat H;

static CGColorRef rgba(CGFloat r, CGFloat g, CGFloat b, CGFloat a) {
  return (CGColorRef)CFAutorelease(CGColorCreateSRGB(r, g, b, a));
}

static CGFloat text(NSString *s, CTFontRef f, CGColorRef col, CGFloat x, CGFloat baseline, CGFloat kern) {
  NSDictionary *a = @{(id)kCTFontAttributeName: (__bridge id)f,
                      (id)kCTForegroundColorAttributeName: (__bridge id)col,
                      (id)kCTKernAttributeName: @(kern)};
  CTLineRef line = CTLineCreateWithAttributedString((CFAttributedStringRef)[[NSAttributedString alloc] initWithString:s attributes:a]);
  CGContextSetTextMatrix(C, CGAffineTransformMakeScale(1, -1));
  CGContextSetTextPosition(C, x, baseline);
  CTLineDraw(line, C);
  CGFloat w = CTLineGetTypographicBounds(line, NULL, NULL, NULL);
  CFRelease(line);
  return w;
}

static CTFontRef sys(CGFloat size, NSFontWeight w) { return (__bridge CTFontRef)[NSFont systemFontOfSize:size weight:w]; }
static CTFontRef mono(CGFloat size) { return (__bridge CTFontRef)[NSFont monospacedSystemFontOfSize:size weight:NSFontWeightRegular]; }

static CGImageRef loadImage(const char *p) {
  CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(p)], NULL);
  CGImageRef img = CGImageSourceCreateImageAtIndex(src, 0, NULL);
  CFRelease(src);
  return img;
}

// Logo tinted to one colour, drawn into rect r (top-left coordinates).
static void logo(CGImageRef img, CGRect r, CGColorRef col) {
  CGContextSaveGState(C);
  CGContextTranslateCTM(C, r.origin.x, r.origin.y + r.size.height);
  CGContextScaleCTM(C, 1, -1);
  CGRect rr = CGRectMake(0, 0, r.size.width, r.size.height);
  CGContextClipToMask(C, rr, img);
  CGContextSetFillColorWithColor(C, col);
  CGContextFillRect(C, rr);
  CGContextRestoreGState(C);
}

static void roundRect(CGRect r, CGFloat rad, CGColorRef fill, CGColorRef stroke, CGFloat lw) {
  CGPathRef p = CGPathCreateWithRoundedRect(r, rad, rad, NULL);
  if (fill) { CGContextAddPath(C, p); CGContextSetFillColorWithColor(C, fill); CGContextFillPath(C); }
  if (stroke) { CGContextAddPath(C, p); CGContextSetStrokeColorWithColor(C, stroke); CGContextSetLineWidth(C, lw); CGContextStrokePath(C); }
  CGPathRelease(p);
}

// ---------- ASCII coin ----------
typedef struct { double x, y, z; } V;
static V v(double x, double y, double z) { return (V){x, y, z}; }
static V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static V mul(V a, double s) { return v(a.x * s, a.y * s, a.z * s); }
static double dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V norm(V a) { return mul(a, 1 / sqrt(dot(a, a))); }

static double RX = -1.08, RZ = 0.32;  // coin tilt
static V toCoin(V p) {  // world -> coin space (inverse rotation)
  double c = cos(-RZ), s = sin(-RZ);
  p = v(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
  c = cos(-RX); s = sin(-RX);
  return v(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}
static double sdf(V w) {
  V p = toCoin(w);
  double r = sqrt(p.x * p.x + p.z * p.z);
  double dx = r - 1.0, dy = fabs(p.y) - 0.13;
  double out = sqrt(fmax(dx, 0) * fmax(dx, 0) + fmax(dy, 0) * fmax(dy, 0));
  double d = fmin(fmax(dx, dy), 0) + out;
  // groove ring and a raised centre boss on both faces
  double tq = hypot(r - 0.80, fabs(p.y) - 0.13);
  d = fmax(d, -(tq - 0.065));
  double boss = fmax(r - 0.45, fabs(p.y) - 0.22);
  d = fmin(d, boss + 0.0);
  return d;
}
static double shade(double u, double y) {
  V o = v(u, y, -6), dir = v(0, 0, 1);
  double t = 0;
  for (int i = 0; i < 160; i++) {
    V p = add(o, mul(dir, t));
    double d = sdf(p);
    if (d < 1e-4) {
      double e = 1e-3;
      V n = norm(v(sdf(add(p, v(e, 0, 0))) - sdf(add(p, v(-e, 0, 0))),
                   sdf(add(p, v(0, e, 0))) - sdf(add(p, v(0, -e, 0))),
                   sdf(add(p, v(0, 0, e))) - sdf(add(p, v(0, 0, -e)))));
      V lp = v(-1.5, 1.6, -1.3), dl = add(lp, mul(p, -1)); double dist = sqrt(dot(dl, dl)); V L = mul(dl, 1 / dist); double att = fmin(1.4, 2.2 / (dist * dist));
      double diff = fmax(dot(n, L), 0);
      V h = norm(add(L, v(0, 0, -1)));
      double spec = pow(fmax(dot(n, h), 0), 24);
      return fmin(1, 0.03 + 0.95 * diff * att + 0.5 * spec * att);
    }
    t += d;
    if (t > 12) break;
  }
  return -1;
}
static double rnd(int a, int b) {  // deterministic hash noise
  unsigned h = (unsigned)(a * 374761393 + b * 668265263);
  h = (h ^ (h >> 13)) * 1274126177u;
  return ((h ^ (h >> 16)) & 0xffff) / 65535.0;
}

static void asciiCard(CGRect card, CGFloat fs) {
  roundRect(card, 44, rgba(0.085, 0.085, 0.09, 1), rgba(1, 1, 1, 0.09), 2);
  CTFontRef f = mono(fs);
  CGFloat cw = fs * 0.602, lh = fs * 1.38;
  int cols = (int)((card.size.width - 80) / cw), rows = (int)((card.size.height - 80) / lh);
  CGFloat x0 = card.origin.x + (card.size.width - cols * cw) / 2;
  CGFloat y0 = card.origin.y + (card.size.height - rows * lh) / 2 + fs;
  const char *ramp = " .:-=+*#%@";
  double scale = fmin(cols * cw, rows * lh) * 0.27;  // pixels per coin unit
  double cx = cols * cw * 0.5, cy = rows * lh * 0.47;
  CGColorRef gray = rgba(0.80, 0.80, 0.80, 0.9);
  CGColorRef mint = rgba(0.45, 0.86, 0.66, 1);
  for (int j = 0; j < rows; j++) {
    NSMutableString *line = [NSMutableString string];
    for (int i = 0; i < cols; i++) {
      double px = i * cw + cw / 2 - cx, py = j * lh + lh / 2 - cy;
      double acc = 0; int hit = 0;
      for (int sx = 0; sx < 2; sx++) for (int sy = 0; sy < 2; sy++) {
        double s = shade((px + (sx - 0.5) * cw * 0.5) / scale, -(py + (sy - 0.5) * lh * 0.5) / scale);
        if (s >= 0) { acc += s; hit++; }
      }
      char ch = ' ';
      if (hit >= 2) {
        int k = (int)round((acc / hit) * 9);
        ch = ramp[k < 1 ? 1 : (k > 9 ? 9 : k)];
      } else {
        // orbit ring of dust around the coin, with gaps
        double ex = px / (scale * 1.75), ey = (py - scale * 0.12) / (scale * 0.55);
        double rr = sqrt(ex * ex + ey * ey);
        double ang = atan2(ey, ex);
        if (fabs(rr - 1) < 0.07 && sin(ang * 5 + 1.3) > -0.5 && rnd(i, j) > 0.15) ch = rnd(j, i) > 0.6 ? ':' : '.';
        // rising trail below the coin
        else if (py > scale * 1.05 && fabs(px + py * 0.18) < scale * 0.28 * (1 - (py - scale) / (scale * 2.2)) && rnd(i, j) > 0.72) ch = '.';
        // scattered specks
        else if (rnd(i * 3, j * 7) > 0.993) ch = '.';
      }
      [line appendFormat:@"%c", ch];
    }
    text(line, f, gray, x0, y0 + j * lh, 0);
  }
  // mint marker on the right edge of the orbit
  double mx = cx + scale * 1.75 * cos(-0.12), my = cy + scale * 0.12 + scale * 0.55 * sin(-0.12);
  int mi = (int)(mx / cw), mj = (int)(my / lh);
  CGRect clear = CGRectMake(x0 + mi * cw, y0 + mj * lh - fs, cw * 2, lh);
  CGContextSetFillColorWithColor(C, rgba(0.085, 0.085, 0.09, 1));
  CGContextFillRect(C, clear);
  text(@"@.", f, mint, x0 + mi * cw, y0 + mj * lh, 0);
}

static void header(CGImageRef lg, CGFloat x, CGFloat y, CGFloat s) {
  CGFloat t = 72 * s;
  roundRect(CGRectMake(x, y, t, t), 16 * s, rgba(0.96, 0.95, 0.93, 1), NULL, 0);
  logo(lg, CGRectMake(x + t * 0.16, y + t * 0.16, t * 0.68, t * 0.68), rgba(0.10, 0.10, 0.10, 1));
  CGFloat bx = x + t + 28 * s, base = y + t / 2 + 14 * s;
  CGFloat w = text(@"Encrypted Finance", sys(40 * s, NSFontWeightMedium), rgba(0.96, 0.95, 0.93, 1), bx, base, -0.4 * s);
  CGFloat dx = bx + w + 34 * s;
  CGContextSetStrokeColorWithColor(C, rgba(1, 1, 1, 0.18));
  CGContextSetLineWidth(C, 2 * s);
  CGContextMoveToPoint(C, dx, y + 14 * s); CGContextAddLineToPoint(C, dx, y + t - 14 * s); CGContextStrokePath(C);
  text(@"Announcement", sys(40 * s, NSFontWeightLight), rgba(0.62, 0.62, 0.62, 1), dx + 34 * s, base, -0.2 * s);
}

static void author(CGImageRef lg, CGFloat x, CGFloat y, CGFloat s) {
  CGFloat d = 86 * s;
  CGContextSetFillColorWithColor(C, rgba(0.13, 0.13, 0.135, 1));
  CGContextFillEllipseInRect(C, CGRectMake(x, y, d, d));
  CGContextSetStrokeColorWithColor(C, rgba(1, 1, 1, 0.08));
  CGContextSetLineWidth(C, 2 * s);
  CGContextStrokeEllipseInRect(C, CGRectMake(x, y, d, d));
  logo(lg, CGRectMake(x + d * 0.24, y + d * 0.24, d * 0.52, d * 0.52), rgba(0.90, 0.89, 0.87, 1));
  text(@"Encrypted Finance", sys(32 * s, NSFontWeightMedium), rgba(0.96, 0.95, 0.93, 1), x + d + 28 * s, y + 30 * s, -0.3 * s);
  text(@"December 4, 2026", sys(32 * s, NSFontWeightRegular), rgba(0.55, 0.55, 0.55, 1), x + d + 28 * s, y + 80 * s, -0.2 * s);
}

static void background(CGFloat W) {
  CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGFloat comps[] = {0.105, 0.105, 0.11, 1, 0.035, 0.035, 0.04, 1};
  CGGradientRef g = CGGradientCreateWithColorComponents(cs, comps, (CGFloat[]){0, 1}, 2);
  CGContextDrawRadialGradient(C, g, CGPointMake(W * 0.08, H * 0.02), 0, CGPointMake(W * 0.08, H * 0.02), hypot(W, H) * 0.85, kCGGradientDrawsAfterEndLocation);
  CGGradientRelease(g); CGColorSpaceRelease(cs);
}

int main(int argc, const char **argv) {
  @autoreleasepool {
    if (argc < 4) { fprintf(stderr, "ascii-post <logo.png> <wide|square> <out.png>\n"); return 1; }
    CGImageRef lg = loadImage(argv[1]);
    BOOL wide = strcmp(argv[2], "wide") == 0;
    CGFloat W = wide ? 2000 : 1600; H = wide ? 1050 : 1600;
    CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    C = CGBitmapContextCreate(NULL, W, H, 8, 0, cs, kCGImageAlphaPremultipliedLast);
    CGContextTranslateCTM(C, 0, H); CGContextScaleCTM(C, 1, -1);
    background(W);
    CGColorRef ink = rgba(0.96, 0.95, 0.93, 1), dim = rgba(0.58, 0.58, 0.58, 1);
    CTFontRef head = sys(wide ? 92 : 96, NSFontWeightLight), sub = sys(wide ? 31 : 34, NSFontWeightRegular);
    if (wide) {
      header(lg, 107, 107, 1);
      text(@"Same mission.", head, ink, 104, 455, -2.6);
      text(@"Stronger foundation.", head, ink, 104, 555, -2.6);
      text(@"$ENCRYPT relaunches on Montra alongside", sub, dim, 108, 648, -0.2);
      text(@"our Elysium testnet. Official CA posted", sub, dim, 108, 694, -0.2);
      text(@"first in t.me/encrypted_fi", sub, dim, 108, 740, -0.2);
      author(lg, 107, 857, 1);
      asciiCard(CGRectMake(1076, 107, 816, 835), 15);
    } else {
      header(lg, 100, 100, 1);
      text(@"Same mission.", head, ink, 96, 330, -2.8);
      text(@"Stronger foundation.", head, ink, 96, 438, -2.8);
      text(@"$ENCRYPT relaunches on Montra alongside our Elysium", sub, dim, 100, 530, -0.2);
      text(@"testnet. Official CA posted first in t.me/encrypted_fi", sub, dim, 100, 580, -0.2);
      asciiCard(CGRectMake(100, 650, 1400, 690), 15);
      author(lg, 100, 1410, 1);
      text(@"Watch for fakes. Verify before you trade.", sys(28, NSFontWeightRegular), dim, 1037, 1462, -0.2);
    }
    CGImageRef out = CGBitmapContextCreateImage(C);
    CGImageDestinationRef dst = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[3])], (__bridge CFStringRef)UTTypePNG.identifier, 1, NULL);
    CGImageDestinationAddImage(dst, out, NULL);
    CGImageDestinationFinalize(dst);
    printf("wrote %s\n", argv[3]);
  }
  return 0;
}
