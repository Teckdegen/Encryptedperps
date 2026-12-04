// "Your liquidation price is a target" post: halftone film background, headline left, a chart of a long being hunted down to its public liquidation line on the right.
// build: clang -fobjc-arc -framework Foundation -framework AVFoundation -framework CoreMedia -framework CoreText -framework CoreGraphics -framework ImageIO -framework UniformTypeIdentifiers liq-post.m -o liq-post
// usage: liq-post <background.jpg> <out.png>   (e.g. public/share/halftone.jpg, already darkened)
#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreText/CoreText.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

static const CGFloat W = 3200, H = 1800, S = 2; // drawn at 2x of a 1600x900 layout; layout y runs top down

static CGColorRef rgba(CGFloat r, CGFloat g, CGFloat b, CGFloat a) {
  CGFloat c[4] = {r, g, b, a};
  CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
  CGColorRef col = CGColorCreate(cs, c);
  CGColorSpaceRelease(cs);
  return col;
}
#define HEX(h, a) rgba(((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0, a)
static CGPoint P(CGFloat x, CGFloat y) { return CGPointMake(x * S, H - y * S); }

static CGFloat text(CGContextRef ctx, NSString *str, NSString *font, CGFloat size, CGFloat kern, CGColorRef color, CGFloat x, CGFloat y, int align) {
  CTFontRef f = CTFontCreateWithName((__bridge CFStringRef)font, size * S, NULL);
  NSDictionary *attrs = @{(id)kCTFontAttributeName: (__bridge id)f, (id)kCTForegroundColorAttributeName: (__bridge id)color, (id)kCTKernAttributeName: @(kern * S)};
  CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)[[NSAttributedString alloc] initWithString:str attributes:attrs]);
  CGFloat w = CTLineGetTypographicBounds(line, NULL, NULL, NULL);
  CGContextSetTextPosition(ctx, x * S - (align == 1 ? w / 2 : align == 2 ? w : 0), H - y * S);
  CTLineDraw(line, ctx);
  CFRelease(line);
  CFRelease(f);
  return w / S;
}

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc < 3) { fprintf(stderr, "usage: liq-post background.jpg out.png\n"); return 1; }
    CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[1])], NULL);
    CGImageRef frame = src ? CGImageSourceCreateImageAtIndex(src, 0, NULL) : NULL;
    if (!frame) { fprintf(stderr, "missing input\n"); return 1; }

    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGContextRef ctx = CGBitmapContextCreate(NULL, W, H, 8, 0, cs, kCGImageAlphaPremultipliedLast);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGFloat fw = CGImageGetWidth(frame), fh = CGImageGetHeight(frame), k = fmax(W / fw, H / fh);
    CGContextDrawImage(ctx, CGRectMake((W - fw * k) / 2, (H - fh * k) / 2, fw * k, fh * k), frame);
    CGContextSetFillColorWithColor(ctx, HEX(0x1b1a19, 0.25));
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    CGFloat locs[2] = {0.55, 1.0}, comps[8] = {0, 0, 0, 0, 0, 0, 0, 0.5};
    CGGradientRef vg = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
    CGContextDrawRadialGradient(ctx, vg, CGPointMake(W / 2, H / 2), 0, CGPointMake(W / 2, H / 2), W * 0.62, kCGGradientDrawsAfterEndLocation);

    CGColorRef paper = HEX(0xf5f2ee, 1), mist = HEX(0xcfc8bf, 1), soft = HEX(0xe4ddd4, 1), red = HEX(0xf0616d, 1);

    // left: the message
    text(ctx, @"ON A PUBLIC PERP DEX", @"Futura-Medium", 20, 6, mist, 80, 240, 0);
    text(ctx, @"Your liquidation", @"Didot-Italic", 92, 0, paper, 80, 352, 0);
    text(ctx, @"price is a target.", @"Didot-Italic", 92, 0, paper, 80, 462, 0);
    text(ctx, @"When everyone can see your size and the", @"AvenirNext-Medium", 28, 0, soft, 84, 556, 0);
    text(ctx, @"exact price that wipes you out, that level", @"AvenirNext-Medium", 28, 0, soft, 84, 598, 0);
    text(ctx, @"stops being a number. It becomes a hunt.", @"AvenirNext-Medium", 28, 0, soft, 84, 640, 0);
    text(ctx, @"trade without a trail", @"SnellRoundhand", 44, 0, mist, 84, 742, 0);

    // right: chart panel
    CGFloat px0 = 860, py0 = 200, px1 = 1530, py1 = 720;
    CGRect panel = CGRectMake(px0 * S, H - py1 * S, (px1 - px0) * S, (py1 - py0) * S);
    CGPathRef rr = CGPathCreateWithRoundedRect(panel, 22 * S, 22 * S, NULL);
    CGContextSaveGState(ctx);
    CGContextSetShadowWithColor(ctx, CGSizeMake(0, -14 * S), 50 * S, HEX(0x000000, 0.6));
    CGContextAddPath(ctx, rr);
    CGContextSetFillColorWithColor(ctx, HEX(0x161616, 0.92));
    CGContextFillPath(ctx);
    CGContextRestoreGState(ctx);
    CGContextAddPath(ctx, rr);
    CGContextSetLineWidth(ctx, 2 * S);
    CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, 0.18));
    CGContextStrokePath(ctx);

    CGFloat hx = px0 + 40;
    hx += text(ctx, @"BTC/USD", @"AvenirNext-DemiBold", 30, 0, paper, hx, py0 + 66, 0) + 14;
    hx += text(ctx, @"100×", @"AvenirNext-DemiBold", 30, 0, mist, hx, py0 + 66, 0) + 14;
    text(ctx, @"LONG", @"AvenirNext-DemiBold", 30, 0, HEX(0x3ecf8e, 1), hx, py0 + 66, 0);

    // "visible to everyone" pill, top right of the panel
    NSString *pill = @"VISIBLE TO EVERYONE";
    CGFloat pw = 236, phx = px1 - 40 - pw, phy = py0 + 38;
    CGPathRef pp = CGPathCreateWithRoundedRect(CGRectMake(phx * S, H - (phy + 34) * S, pw * S, 34 * S), 17 * S, 17 * S, NULL);
    CGContextAddPath(ctx, pp);
    CGContextSetFillColorWithColor(ctx, HEX(0xf0616d, 0.16));
    CGContextFillPath(ctx);
    text(ctx, pill, @"Futura-Medium", 14, 2.5, red, phx + pw / 2, phy + 23, 1);

    // price path: chop near entry, a slow bleed, then one long wick straight into the liquidation line
    CGFloat cx0 = px0 + 40, cx1 = px1 - 40, cy0 = py0 + 120, cy1 = py1 - 70;
    CGFloat entryY = cy0 + 90, liqY = cy1 - 40;
    const int N = 140;
    CGFloat ys[N];
    srand48(7);
    CGFloat y = entryY + 6;
    for (int i = 0; i < N; i++) {
      CGFloat t = (CGFloat)i / (N - 1);
      CGFloat drift = t < 0.35 ? 0 : (t - 0.35) * 150;
      y += (drand48() - 0.5) * 16;
      y += ((entryY + drift) - y) * 0.12;
      ys[i] = y;
    }
    ys[N - 3] = ys[N - 4] + 30;
    ys[N - 2] = liqY + 2; // the wick
    ys[N - 1] = ys[N - 4] + 18;

    // entry and liquidation lines
    CGFloat dash[2] = {6 * S, 8 * S};
    CGContextSetLineDash(ctx, 0, dash, 2);
    CGContextSetLineWidth(ctx, 1.5 * S);
    CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, 0.35));
    CGContextMoveToPoint(ctx, P(cx0, entryY).x, P(cx0, entryY).y);
    CGContextAddLineToPoint(ctx, P(cx1, entryY).x, P(cx1, entryY).y);
    CGContextStrokePath(ctx);
    CGContextSetStrokeColorWithColor(ctx, HEX(0xf0616d, 0.9));
    CGContextSetLineWidth(ctx, 2 * S);
    CGContextMoveToPoint(ctx, P(cx0, liqY).x, P(cx0, liqY).y);
    CGContextAddLineToPoint(ctx, P(cx1, liqY).x, P(cx1, liqY).y);
    CGContextStrokePath(ctx);
    CGContextSetLineDash(ctx, 0, NULL, 0);
    text(ctx, @"ENTRY  $60,630", @"Menlo-Regular", 15, 1.5, HEX(0xf5f2ee, 0.6), cx0, entryY + 30, 0);
    text(ctx, @"LIQUIDATION  $60,024", @"Menlo-Regular", 15, 1.5, red, cx0, liqY - 12, 0);

    // the price line
    CGContextSetLineJoin(ctx, kCGLineJoinRound);
    CGContextSetLineWidth(ctx, 2.5 * S);
    CGContextSetStrokeColorWithColor(ctx, paper);
    for (int i = 0; i < N; i++) {
      CGPoint q = P(cx0 + (cx1 - cx0 - 30) * i / (N - 1), ys[i]);
      if (i) CGContextAddLineToPoint(ctx, q.x, q.y); else CGContextMoveToPoint(ctx, q.x, q.y);
    }
    CGContextStrokePath(ctx);

    // crosshair on the wick
    CGPoint hit = P(cx0 + (cx1 - cx0 - 30) * (N - 2) / (N - 1), liqY);
    CGContextSetStrokeColorWithColor(ctx, red);
    CGContextSetLineWidth(ctx, 2.5 * S);
    CGContextStrokeEllipseInRect(ctx, CGRectMake(hit.x - 30 * S, hit.y - 30 * S, 60 * S, 60 * S));
    CGContextSetLineWidth(ctx, 1.5 * S);
    CGContextStrokeEllipseInRect(ctx, CGRectMake(hit.x - 13 * S, hit.y - 13 * S, 26 * S, 26 * S));
    CGFloat arms[4][4] = {{-46, 0, -34, 0}, {34, 0, 46, 0}, {0, -46, 0, -34}, {0, 34, 0, 46}};
    CGContextSetLineWidth(ctx, 2.5 * S);
    for (int i = 0; i < 4; i++) {
      CGContextMoveToPoint(ctx, hit.x + arms[i][0] * S, hit.y + arms[i][1] * S);
      CGContextAddLineToPoint(ctx, hit.x + arms[i][2] * S, hit.y + arms[i][3] * S);
    }
    CGContextStrokePath(ctx);
    CGContextSetFillColorWithColor(ctx, red);
    CGContextFillEllipseInRect(ctx, CGRectMake(hit.x - 4 * S, hit.y - 4 * S, 8 * S, 8 * S));

    text(ctx, @"price only had to visit once", @"Didot-Italic", 22, 0, HEX(0xf5f2ee, 0.55), cx1, py1 - 26, 2);

    text(ctx, @"encrypted.finance", @"Menlo-Regular", 18, 2, HEX(0xf5f2ee, 0.75), 1520, 846, 2);
    text(ctx, @"@EncryptedFi", @"Menlo-Regular", 18, 2, HEX(0xf5f2ee, 0.75), 80, 846, 0);

    CGImageRef out = CGBitmapContextCreateImage(ctx);
    CGImageDestinationRef dst = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[2])], (__bridge CFStringRef)UTTypePNG.identifier, 1, NULL);
    CGImageDestinationAddImage(dst, out, NULL);
    bool ok = CGImageDestinationFinalize(dst);
    printf("%s\n", ok ? "ok" : "failed");
    return ok ? 0 : 1;
  }
}
