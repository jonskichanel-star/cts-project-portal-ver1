import { jsPDF } from 'jspdf';
import { EotApplication, TelecomProject } from '../types';
import { computeWorkMilestoneTotals } from './stageAccumulation';
import { getEffectiveWayleave } from './wayleaveUtils';

function sanitizeFileName(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Generates and downloads a formal Extension of Time (EOT) PDF document
 * for a single EOT application on a project.
 */
export function generateEotPdf(project: TelecomProject, eot: EotApplication): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentWidth, 7.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title.toUpperCase(), margin + 3, y + 5);
    y += 10.5;
  };

  const drawKeyValueRow = (
    leftLabel: string,
    leftValue: string,
    rightLabel?: string,
    rightValue?: string
  ) => {
    ensureSpace(11);
    const colWidth = rightLabel ? contentWidth / 2 - 2 : contentWidth;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(leftLabel, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const leftLines = doc.splitTextToSize(leftValue || '-', colWidth);
    doc.text(leftLines, margin, y + 4);

    let maxLines = leftLines.length;

    if (rightLabel) {
      const rightX = margin + contentWidth / 2 + 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(rightLabel, rightX, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      const rightLines = doc.splitTextToSize(rightValue || '-', colWidth);
      doc.text(rightLines, rightX, y + 4);
      maxLines = Math.max(maxLines, rightLines.length);
    }

    y += 4.5 + maxLines * 4.2 + 1.5;
  };

  // Top Header Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 24, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('EXTENSION OF TIME (EOT) APPLICATION REPORT', margin + 5, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `CTS Project Dashboard  |  EOT Reference: ${eot.eotRefNo}  |  Generated: ${new Date().toISOString().split('T')[0]}`,
    margin + 5,
    y + 14.5
  );

  // Status Pill in Banner
  const statusBg: [number, number, number] =
    eot.status === 'Approved'
      ? [16, 185, 129]
      : eot.status === 'Rejected'
      ? [225, 29, 72]
      : [217, 119, 6];
  doc.setFillColor(statusBg[0], statusBg[1], statusBg[2]);
  doc.roundedRect(pageWidth - margin - 46, y + 5, 41, 7.5, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(eot.status.toUpperCase(), pageWidth - margin - 25.5, y + 9.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(147, 197, 253);
  doc.text(`Site: ${project.code} — ${project.name}`, margin + 5, y + 20.5);

  y += 29;

  // Section 1: Project & Contractor Details
  const milestoneTotals = computeWorkMilestoneTotals(project);
  const wayleave = getEffectiveWayleave(project);

  drawSectionHeader('1. Project & Contractor Information');
  drawKeyValueRow('Project Code', project.code, 'Project Type', project.projectType || '-');
  drawKeyValueRow('Project Name', project.name, 'Sabah District', project.region || '-');
  drawKeyValueRow(
    'Contractor Organization',
    eot.contractor || project.contractor,
    'Lead Technician / PIC',
    project.leadTechnician || '-'
  );
  drawKeyValueRow(
    'PO Number',
    project.poNumber || 'N/A',
    'Overall Physical Progress',
    `${milestoneTotals.totalCompletionPercentage}% (${project.status})`
  );
  drawKeyValueRow(
    'Wayleave Status',
    `${wayleave.wayleaveStatus} (${wayleave.progressPercentage}%)`,
    'Site Address / Corridor',
    project.siteAddress || '-'
  );

  y += 2;

  // Section 2: RFS Timeline & Requested Extension
  drawSectionHeader('2. RFS Date & Extension of Time Summary');
  drawKeyValueRow(
    'Original / Pre-EOT CTS RFS Date',
    project.originalCtsRfsDate || eot.currentRfsDate || '-',
    'Requested New RFS Date',
    eot.requestedNewRfsDate || '-'
  );
  drawKeyValueRow(
    'Extension Duration Requested',
    `${eot.extensionDays > 0 ? `+${eot.extensionDays}` : eot.extensionDays} Calendar Day(s)`,
    'Submitted Date & Officer',
    `${eot.submittedDate} (${eot.submittedBy})`
  );

  if (eot.status === 'Approved') {
    drawKeyValueRow(
      'Approved New RFS Date',
      eot.approvedNewRfsDate || eot.requestedNewRfsDate,
      'Active Project CTS RFS Date',
      project.ctsRfsDate || eot.approvedNewRfsDate || '-'
    );
  }

  y += 2;

  // Section 3: Detailed Justification
  drawSectionHeader('3. Delay Category & Detailed Justification');
  drawKeyValueRow('Justification Category', eot.justificationCategory || '-');

  ensureSpace(18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Detailed Justification & Root Cause:', margin, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const justLines = doc.splitTextToSize(eot.detailedJustification || '-', contentWidth - 4);
  for (const line of justLines) {
    ensureSpace(6);
    doc.text(line, margin + 2, y);
    y += 4.5;
  }
  y += 2.5;

  if (eot.mitigationPlan && eot.mitigationPlan.trim()) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Recovery & Mitigation Plan:', margin, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const mitLines = doc.splitTextToSize(eot.mitigationPlan.trim(), contentWidth - 4);
    for (const line of mitLines) {
      ensureSpace(6);
      doc.text(line, margin + 2, y);
      y += 4.5;
    }
    y += 2.5;
  }

  y += 2;

  // Section 4: CTS Approval Determination
  drawSectionHeader('4. CTS Approval Determination');
  drawKeyValueRow(
    'Approval Status',
    eot.status,
    'Reviewed By (CTS Admin)',
    eot.reviewedBy || 'Pending Review'
  );
  drawKeyValueRow(
    'Review Date',
    eot.reviewedAt ? eot.reviewedAt.split('T')[0] : 'Pending',
    'New Approved RFS Date',
    eot.status === 'Approved'
      ? eot.approvedNewRfsDate || eot.requestedNewRfsDate
      : eot.status === 'Rejected'
      ? 'Not Approved (Original RFS Maintained)'
      : 'Pending CTS Decision'
  );

  if (eot.decisionRemarks && eot.decisionRemarks.trim()) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('CTS Approval / Review Remarks:', margin, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const remarkLines = doc.splitTextToSize(eot.decisionRemarks.trim(), contentWidth - 4);
    for (const line of remarkLines) {
      ensureSpace(6);
      doc.text(line, margin + 2, y);
      y += 4.5;
    }
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `CTS Project Dashboard — Official EOT Record (${eot.eotRefNo})`,
      margin,
      pageHeight - 7.5
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right'
    });
  }

  const fileName = `${sanitizeFileName(eot.eotRefNo)}-${sanitizeFileName(project.code)}.pdf`;
  doc.save(fileName);
  return fileName;
}
