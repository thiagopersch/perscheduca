import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { SHIFTS } from "@/modules/academic/schemas";
import { STATUS_LABELS } from "@/modules/assessment/calc";
import type { ReportCard } from "@/modules/assessment/service";

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica" },
  school: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  title: { fontSize: 12, marginTop: 12, marginBottom: 8, fontFamily: "Helvetica-Bold" },
  line: { marginBottom: 3 },
  row: { flexDirection: "row", borderBottom: "0.5pt solid #999", paddingVertical: 4 },
  head: { fontFamily: "Helvetica-Bold" },
  subject: { flex: 3 },
  cell: { flex: 1, textAlign: "center" },
  status: { flex: 2 },
  body: { marginTop: 24, fontSize: 12, lineHeight: 1.6 },
  signature: { marginTop: 72, textAlign: "center" },
});

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const issuedOn = () =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date());

function Header({ card, title }: { card: ReportCard; title: string }) {
  const { student, classGroup } = card.enrollment;
  return (
    <View>
      <Text style={styles.school}>{classGroup.academicYear.school.name}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.line}>Aluno: {student.name}</Text>
      <Text style={styles.line}>Nascimento: {date.format(student.birthDate)}</Text>
      <Text style={styles.line}>
        {classGroup.academicYear.year} · {classGroup.gradeLevel.name} · {classGroup.name} ·{" "}
        {SHIFTS[classGroup.shift]}
      </Text>
    </View>
  );
}

function Grades({ card }: { card: ReportCard }) {
  const terms = card.enrollment.classGroup.academicYear.terms;
  return (
    <View style={{ marginTop: 10 }}>
      <View style={[styles.row, styles.head]}>
        <Text style={styles.subject}>Disciplina</Text>
        {terms.map((term) => (
          <Text key={term.id} style={styles.cell}>
            {term.number}º
          </Text>
        ))}
        <Text style={styles.cell}>Média</Text>
        <Text style={styles.cell}>Exame</Text>
        <Text style={styles.cell}>Final</Text>
        <Text style={styles.status}>Situação</Text>
      </View>
      {card.subjects.map((subject) => (
        <View key={subject.id} style={styles.row} wrap={false}>
          <Text style={styles.subject}>{subject.name}</Text>
          {subject.terms.map((value, index) => (
            <Text key={index} style={styles.cell}>
              {value ?? "-"}
            </Text>
          ))}
          <Text style={styles.cell}>{subject.annual ?? "-"}</Text>
          <Text style={styles.cell}>{subject.exam ?? "-"}</Text>
          <Text style={styles.cell}>{subject.final ?? "-"}</Text>
          <Text style={styles.status}>{STATUS_LABELS[subject.status]}</Text>
        </View>
      ))}
      <Text style={{ marginTop: 8 }}>
        Frequência no ano: {card.attendance ? `${card.attendance}%` : "sem chamadas"}
      </Text>
    </View>
  );
}

export function renderReportCards(cards: ReportCard[]) {
  return renderToBuffer(
    <Document title="Boletim">
      {cards.map((card) => (
        <Page key={card.enrollment.id} size="A4" orientation="landscape" style={styles.page}>
          <Header card={card} title="Boletim escolar" />
          <Grades card={card} />
          <Text style={{ marginTop: 16 }}>Emitido em {issuedOn()}.</Text>
        </Page>
      ))}
    </Document>,
  );
}

export function renderTranscript(cards: ReportCard[]) {
  const [first] = cards;
  const { student } = first!.enrollment;
  return renderToBuffer(
    <Document title="Histórico escolar">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Text style={styles.title}>Histórico escolar</Text>
        <Text style={styles.line}>Aluno: {student.name}</Text>
        <Text style={styles.line}>Nascimento: {date.format(student.birthDate)}</Text>
        {cards.map((card) => {
          const { classGroup } = card.enrollment;
          return (
            <View key={card.enrollment.id} style={{ marginTop: 14 }}>
              <Text style={styles.head}>
                {classGroup.academicYear.year} · {classGroup.academicYear.school.name} ·{" "}
                {classGroup.gradeLevel.name} ·{" "}
                {card.subjects.reduce((sum, item) => sum + item.annualHours, 0)} horas
              </Text>
              <Grades card={card} />
            </View>
          );
        })}
        <Text style={{ marginTop: 16 }}>Emitido em {issuedOn()}.</Text>
        <Text style={styles.signature}>Assinatura da direção</Text>
      </Page>
    </Document>,
  );
}

export function renderDeclaration(card: ReportCard) {
  const { student, classGroup } = card.enrollment;
  return renderToBuffer(
    <Document title="Declaração de matrícula">
      <Page size="A4" style={styles.page}>
        <Text style={styles.school}>{classGroup.academicYear.school.name}</Text>
        <Text style={styles.title}>Declaração de matrícula</Text>
        <Text style={styles.body}>
          Declaramos que {student.name}, com nascimento em {date.format(student.birthDate)}, tem
          matrícula ativa nesta escola no ano letivo de {classGroup.academicYear.year}, na turma{" "}
          {classGroup.name} ({classGroup.gradeLevel.name}), turno {SHIFTS[classGroup.shift]}.
        </Text>
        <Text style={styles.body}>Emitida em {issuedOn()}.</Text>
        <Text style={styles.signature}>Assinatura da secretaria</Text>
      </Page>
    </Document>,
  );
}
