// Feature announcement graphic: halftone film background, headline on the left, a product image on the right.
// build: clang -fobjc-arc -framework Foundation -framework AVFoundation -framework CoreMedia -framework CoreText -framework CoreGraphics -framework ImageIO -framework UniformTypeIdentifiers feature-post.m -o feature-post
// usage: feature-post <video.mp4> <seconds> <shot.png> <out.png>
#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreText/CoreText.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

static const CGFloat W = 3200, H = 1800, S = 2; // drawn at 2x of a 1600x900 layout

static CGColorRef rgba(CGFloat r, CGFloat g, CGFloat b, CGFloat a) {
  CGFloat c[4] = {r, g, b, a};
  CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
  CGColorRef col = CGColorCreate(cs, c);
  CGColorSpaceRelease(cs);
  return col;
}
#define HEX(h, a) rgba(((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0, a)

static void text(CGContextRef ctx, NSString *str, NSString *font, CGFloat size, CGFloat kern, CGColorRef color, CGFloat x, CGFloat y, int align) {
  CTFontRef f = CTFontCreateWithName((__bridge CFStringRef)font, size * S, NULL);
  NSDictionary *attrs = @{(id)kCTFontAttributeName: (__bridge id)f, (id)kCTForegroundColorAttributeName: (__bridge id)color, (id)kCTKernAttributeName: @(kern * S)};
  CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)[[NSAttributedString alloc] initWithString:str attributes:attrs]);
  CGFloat w = CTLineGetTypographicBounds(line, NULL, NULL, NULL);
  CGContextSetTextPosition(ctx, x * S - (align == 1 ? w / 2 : align == 2 ? w : 0), H - y * S);
  CTLineDraw(line, ctx);
  CFRelease(line);
  CFRelease(f);
}

static CGImageRef loadPNG(const char *path) {
  CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(path)], NULL);
  return src ? CGImageSourceCreateImageAtIndex(src, 0, NULL) : NULL;
}

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc < 5) { fprintf(stderr, "usage: feature-post video seconds shot.png out.png\n"); return 1; }
    AVAssetImageGenerator *gen = [AVAssetImageGenerator assetImageGeneratorWithAsset:[AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:@(argv[1])] options:nil]];
    gen.requestedTimeToleranceBefore = kCMTimeZero;
    gen.requestedTimeToleranceAfter = kCMTimeZero;
    CGImageRef frame = [gen copyCGImageAtTime:CMTimeMakeWithSeconds(atof(argv[2]), 600) actualTime:NULL error:nil];
    CGImageRef shot = loadPNG(argv[3]);
    if (!frame || !shot) { fprintf(stderr, "missing input\n"); return 1; }

    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGContextRef ctx = CGBitmapContextCreate(NULL, W, H, 8, 0, cs, kCGImageAlphaPremultipliedLast);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGFloat fw = CGImageGetWidth(frame), fh = CGImageGetHeight(frame), k = fmax(W / fw, H / fh) * 1.08;
    CGContextDrawImage(ctx, CGRectMake((W - fw * k) / 2 - 60, (H - fh * k) / 2, fw * k, fh * k), frame);
    CGContextSetFillColorWithColor(ctx, HEX(0x1b1a19, 0.72));
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    CGFloat locs[2] = {0.55, 1.0}, comps[8] = {0, 0, 0, 0, 0, 0, 0, 0.5};
    CGGradientRef vg = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
    CGContextDrawRadialGradient(ctx, vg, CGPointMake(W / 2, H / 2), 0, CGPointMake(W / 2, H / 2), W * 0.62, kCGGradientDrawsAfterEndLocation);

    CGColorRef paper = HEX(0xf5f2ee, 1), mist = HEX(0xcfc8bf, 1), soft = HEX(0xe4ddd4, 1);
    text(ctx, @"NEW IN THE TERMINAL", @"Futura-Medium", 20, 6, mist, 80, 250, 0);
    text(ctx, @"Share", @"Didot-Italic", 112, 0, paper, 80, 375, 0);
    text(ctx, @"your wins.", @"Didot-Italic", 112, 0, paper, 80, 495, 0);
    text(ctx, @"One tap turns any trade into a card", @"AvenirNext-Medium", 30, 0, soft, 84, 588, 0);
    text(ctx, @"with your chart, entry, exit and ROI.", @"AvenirNext-Medium", 30, 0, soft, 84, 632, 0);
    text(ctx, @"Hide the dollar amounts if you like.", @"AvenirNext-Medium", 30, 0, soft, 84, 676, 0);
    text(ctx, @"your trades, your call", @"SnellRoundhand", 44, 0, mist, 84, 766, 0);

    // the card, right side, with a soft shadow and rounded corners
    CGFloat cw = 760 * S, ch = cw * CGImageGetHeight(shot) / CGImageGetWidth(shot);
    CGRect r = CGRectMake(W - 70 * S - cw, (H - ch) / 2 + 10 * S, cw, ch);
    CGContextSaveGState(ctx);
    CGContextSetShadowWithColor(ctx, CGSizeMake(0, -14 * S), 50 * S, HEX(0x000000, 0.6));
    CGPathRef rr = CGPathCreateWithRoundedRect(r, 22 * S, 22 * S, NULL);
    CGContextAddPath(ctx, rr);
    CGContextSetFillColorWithColor(ctx, HEX(0x161616, 1));
    CGContextFillPath(ctx);
    CGContextRestoreGState(ctx);
    CGContextSaveGState(ctx);
    CGContextAddPath(ctx, rr);
    CGContextClip(ctx);
    CGContextDrawImage(ctx, r, shot);
    CGContextRestoreGState(ctx);
    CGContextAddPath(ctx, rr);
    CGContextSetLineWidth(ctx, 2 * S);
    CGContextSetStrokeColorWithColor(ctx, HEX(0xf5f2ee, 0.18));
    CGContextStrokePath(ctx);

    text(ctx, @"encrypted.finance", @"Menlo-Regular", 18, 2, HEX(0xf5f2ee, 0.75), 1520, 846, 2);
    text(ctx, @"@EncryptedFi", @"Menlo-Regular", 18, 2, HEX(0xf5f2ee, 0.75), 80, 846, 0);

    CGImageRef out = CGBitmapContextCreateImage(ctx);
    CGImageDestinationRef dst = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[4])], (__bridge CFStringRef)UTTypePNG.identifier, 1, NULL);
    CGImageDestinationAddImage(dst, out, NULL);
    bool ok = CGImageDestinationFinalize(dst);
    printf("%s\n", ok ? "ok" : "failed");
    return ok ? 0 : 1;
  }
}
