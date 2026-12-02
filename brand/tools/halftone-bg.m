// Exports a darkened halftone frame from the launch film as a JPEG background.
// build: clang -fobjc-arc -framework Foundation -framework AVFoundation -framework CoreMedia -framework CoreGraphics -framework ImageIO -framework UniformTypeIdentifiers halftone-bg.m -o halftone-bg
// usage: halftone-bg <video.mp4> <seconds> <width> <height> <darken 0..1> <out.jpg>
#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc < 7) { fprintf(stderr, "usage: halftone-bg video seconds width height darken out.jpg\n"); return 1; }
    CGFloat W = atof(argv[3]), H = atof(argv[4]), dark = atof(argv[5]);
    AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:@(argv[1])] options:nil];
    AVAssetImageGenerator *gen = [AVAssetImageGenerator assetImageGeneratorWithAsset:asset];
    gen.requestedTimeToleranceBefore = kCMTimeZero;
    gen.requestedTimeToleranceAfter = kCMTimeZero;
    NSError *err = nil;
    CGImageRef frame = [gen copyCGImageAtTime:CMTimeMakeWithSeconds(atof(argv[2]), 600) actualTime:NULL error:&err];
    if (!frame) { fprintf(stderr, "frame: %s\n", err.localizedDescription.UTF8String); return 1; }

    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGContextRef ctx = CGBitmapContextCreate(NULL, W, H, 8, 0, cs, kCGImageAlphaPremultipliedLast);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGFloat fw = CGImageGetWidth(frame), fh = CGImageGetHeight(frame);
    CGFloat k = fmax(W / fw, H / fh) * 1.08;
    CGContextDrawImage(ctx, CGRectMake((W - fw * k) / 2, (H - fh * k) / 2, fw * k, fh * k), frame);
    CGFloat fill[4] = {22 / 255.0, 22 / 255.0, 22 / 255.0, dark};
    CGContextSetFillColor(ctx, fill);
    CGContextSetFillColorSpace(ctx, cs);
    CGContextSetRGBFillColor(ctx, fill[0], fill[1], fill[2], fill[3]);
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    CGFloat locs[2] = {0.55, 1.0};
    CGFloat comps[8] = {0, 0, 0, 0, 0, 0, 0, 0.5};
    CGGradientRef vg = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
    CGContextDrawRadialGradient(ctx, vg, CGPointMake(W / 2, H / 2), 0, CGPointMake(W / 2, H / 2), W * 0.62, kCGGradientDrawsAfterEndLocation);

    CGImageRef out = CGBitmapContextCreateImage(ctx);
    CGImageDestinationRef dst = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[6])], (__bridge CFStringRef)UTTypeJPEG.identifier, 1, NULL);
    CGImageDestinationAddImage(dst, out, (__bridge CFDictionaryRef)@{(id)kCGImageDestinationLossyCompressionQuality: @0.8});
    bool ok = CGImageDestinationFinalize(dst);
    printf("%s\n", ok ? "ok" : "failed");
    return ok ? 0 : 1;
  }
}
