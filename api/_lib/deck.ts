import PptxGenJS from 'pptxgenjs'
import type { SlideOutline } from './artifactSchemas.js'

// Monochrome palette matching the app's own visual direction.
const INK = '171816'
const MUTED = '7B7D78'
const LINE = 'E8E9E5'
const PAPER = 'FFFFFF'

export function downloadFileNameFor(docFileName: string): string {
  const base = docFileName.replace(/\.[^.]+$/, '').trim() || 'document'
  return `${base} - Presentation.pptx`
}

export async function renderDeck(outline: SlideOutline): Promise<Uint8Array> {
  const pres = new PptxGenJS()
  pres.defineLayout({ name: 'CLARIO_16X9', width: 10, height: 5.63 })
  pres.layout = 'CLARIO_16X9'

  const title = pres.addSlide()
  title.background = { color: INK }
  title.addText(outline.deckTitle, {
    x: 0.6, y: 2.0, w: 8.8, h: 1.4,
    fontFace: 'Georgia', fontSize: 36, color: PAPER, bold: false,
  })
  if (outline.deckSubtitle) {
    title.addText(outline.deckSubtitle, {
      x: 0.6, y: 3.3, w: 8.8, h: 0.6,
      fontFace: 'Arial', fontSize: 14, color: 'C9CAC5',
    })
  }
  title.addText('CLARIO', {
    x: 0.6, y: 0.5, w: 4, h: 0.4,
    fontFace: 'Arial', fontSize: 11, color: '9A9B96', charSpacing: 2,
  })

  for (const slide of outline.slides) {
    const s = pres.addSlide()
    s.background = { color: PAPER }
    if (slide.kicker) {
      s.addText(slide.kicker.toUpperCase(), {
        x: 0.6, y: 0.45, w: 8.8, h: 0.35,
        fontFace: 'Arial', fontSize: 10, color: MUTED, bold: true, charSpacing: 1.2,
      })
    }
    s.addText(slide.title, {
      x: 0.6, y: 0.82, w: 8.8, h: 0.9,
      fontFace: 'Georgia', fontSize: 26, color: INK,
    })
    s.addShape('line', { x: 0.6, y: 1.72, w: 0.6, h: 0, line: { color: INK, width: 2 } })

    if (slide.bullets.length > 0) {
      s.addText(
        slide.bullets.map((bullet) => ({ text: bullet, options: { bullet: { code: '2022' }, breakLine: true } })),
        {
          x: 0.6, y: 2.05, w: 8.8, h: 3.0,
          fontFace: 'Arial', fontSize: 14, color: '3D3F3A', lineSpacingMultiple: 1.35,
        },
      )
    }
    s.addShape('line', { x: 0, y: 5.5, w: 10, h: 0, line: { color: LINE, width: 1 } })

    if (slide.notes) s.addNotes(slide.notes)
  }

  const buffer = await pres.write({ outputType: 'nodebuffer' })
  return buffer as Uint8Array
}
