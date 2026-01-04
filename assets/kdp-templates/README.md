# KDP Book Cover Templates

This folder contains the original KDP book cover templates and their upscaled versions at 300 DPI.

## Template Specifications

### 1. 8.5" × 11" Book
- **Trim Size**: 215.90mm × 279.40mm (8.5" × 11")
- **Overall Dimensions**: 439.52mm × 285.75mm (17.304" × 11.250")
- **Target Resolution**: 5256px × 3413px @ 300 DPI
- **Spine Width**: 0.054" (1.37mm)
- **Barcode Area**: 2.000" × 1.200" (50.80mm × 30.48mm)

### 2. 8" × 10" Book
- **Trim Size**: 203.20mm × 254.00mm (8" × 10")
- **Overall Dimensions**: 414.12mm × 260.35mm (16.304" × 10.250")
- **Target Resolution**: 4891px × 3075px @ 300 DPI
- **Spine Width**: 0.054" (1.37mm)
- **Barcode Area**: 2.000" × 1.200" (50.80mm × 30.48mm)

### 3. 6" × 9" Book
- **Trim Size**: 152.40mm × 228.60mm (6" × 9")
- **Overall Dimensions**: 312.52mm × 234.95mm (12.304" × 9.250")
- **Target Resolution**: 3691px × 2775px @ 300 DPI
- **Spine Width**: 0.054" (1.37mm)
- **Barcode Area**: 2.000" × 1.200" (50.80mm × 30.48mm)

### 4. 7" × 10" Book
- **Trim Size**: 177.80mm × 254.00mm (7" × 10")
- **Overall Dimensions**: 363.32mm × 260.35mm (14.304" × 10.250")
- **Target Resolution**: 4291px × 3075px @ 300 DPI
- **Spine Width**: 0.054" (1.37mm)
- **Barcode Area**: 2.000" × 1.200" (50.80mm × 30.48mm)

### 5. 5" × 8" Book
- **Trim Size**: 127.00mm × 203.20mm (5" × 8")
- **Overall Dimensions**: 261.72mm × 209.55mm (10.304" × 8.250")
- **Target Resolution**: 3091px × 2475px @ 300 DPI
- **Spine Width**: 0.054" (1.37mm)
- **Barcode Area**: 2.000" × 1.200" (50.80mm × 30.48mm)

## File Naming Convention

Original templates should be named:
- `template_8.5x11.png`
- `template_8x10.png`
- `template_6x9.png`
- `template_7x10.png`
- `template_5x8.png`

Upscaled versions will be saved in `upscaled/` folder with `_upscaled` suffix.

## Usage

To upscale the templates to their exact dimensions at 300 DPI:

```bash
node scripts/upscaleKdpTemplates.js
```

## Template Guidelines

All templates include:
- **Black Solid Line** = Trim Size (where the book will be cut)
- **Blue Dashed Line** = Spine Fold (fold placement may vary slightly)
- **White Area** = Live Area (position logos, text, and essential images here)
- **Red Area** = Out of Live/Bleed (background artwork must fill this area)
- **Barcode Location**: 2.000" × 1.200" in lower right corner of BACK (left) side
- **Resolution**: 300 DPI for print quality
- **Color Mode**: CMYK recommended for printing
- **Format**: PDF or JPG for final submission
