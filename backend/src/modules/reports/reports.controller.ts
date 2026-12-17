import { Controller, Get, Res, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger'
import PDFDocument from 'pdfkit'
import type { Response } from 'express'
import { JwtAuthGuard } from '../../security/auth'
import { DatabaseService } from '../../infrastructure/database.service'

@ApiTags('Reportes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly database: DatabaseService) {}

  @Get('appointments.pdf')
  @ApiOperation({ summary: 'Descarga el reporte de citas en PDF' })
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'Archivo PDF generado con la agenda de citas.' })
  async appointments(@Res() response: Response) {
    const rows = await this.database.getAppointmentsReportRows()
    const pdf = new PDFDocument({ size: 'A4', margin: 44 })
    const chunks: Buffer[] = []
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk))
    const completed = new Promise<Buffer>((resolve, reject) => {
      pdf.on('end', () => resolve(Buffer.concat(chunks)))
      pdf.on('error', reject)
    })
    pdf.fontSize(20).fillColor('#267f73').text('Sonrisa · Reporte de citas')
    pdf.moveDown(0.35).fontSize(9).fillColor('#667').text(`Generado: ${new Date().toLocaleString('es-MX')}`)
    pdf.moveDown().fontSize(10).fillColor('#333')
    for (const row of rows) {
      const text = `${row.date} ${row.time} | ${row.patientName} | ${row.doctorName} | ${row.treatment} | ${row.status}`
      pdf.text(text, { width: 505 })
      pdf.moveDown(0.4)
    }
    if (!rows.length) pdf.text('No hay citas registradas.')
    pdf.end()
    response.setHeader('Content-Type', 'application/pdf')
    response.setHeader('Content-Disposition', 'attachment; filename="reporte-citas.pdf"')
    response.send(await completed)
  }
}
