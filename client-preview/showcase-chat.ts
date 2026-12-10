import type { AiConversation, AiReport, AiResult, AiSettings, AiTurn } from './product/shared/ai'
import { people, studioCity, studioTimeZone } from './people'
import { operationsSummary } from './operations-data'

const chats = new Map<string, { meta: AiConversation; turns: AiTurn[] }>()
let seeded = false
const fresh = () => crypto.randomUUID()

const settings: AiSettings = {
  requestAllowance: { limit: 0, remaining: 0, resetsAt: '' },
  funding: 'rekann',
  builtinAvailable: true,
  workspaceKeyConnected: false,
  unavailableReason: null,
  workspaceUsedToday: 0,
  workspaceKeyLimits: { monthlyTokens: 0, dailyRequests: 0 },
  enabled: true,
  connected: false,
  admin: false,
  available: true,
  allowWrites: false,
  allowedRoles: [],
  monthlyTokens: null,
  dailyRequests: null,
  usedTokens: 0,
  usedToday: 0,
  version: 1,
  model: 'Preview',
}

function groupLabels(labels: string[]) {
  const counts = new Map<string, number>()
  for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1)
  return [...counts]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
}

function answer(message: string): AiResult {
  const q = message.toLowerCase()
  const id =
    /\b(siapa|yang|berapa|karyawan|pegawai|tim|cuti|daftar|rekap|kehadiran|absensi|dari|kami|saya|tolong|hari|apakah|dokumen|kenalkan|tampilkan|ada|halo|hai|jumlah|cari|masuk|terlambat|hadir|anggota|mau|bisa|izin|bagaimana|ingin|departemen|kantor|selamat|kerja|proyek|baru|jadwal|untuk|dengan|buat|jelas|tambahkan|ubah)\b/.test(
      q,
    )
  const t = (en: string, indo: string) => (id ? indo : en)
  const caption = t('Acme · Sample workspace', 'Acme · Workspace contoh')
  const source = (label: string, path: string) => [{ label, path }]
  const wrap = (text: string, report: AiReport, label: string, path: string): AiResult => ({
    message: text,
    report,
    sources: source(label, path),
    language: id ? 'id' : 'en',
  })
  if (
    /\b(delete|remove|add|create|update|invite|send|hapus|ubah|buatkan|buat|tambah|tambahkan|kirim|undang|approve|reject|setujui|tolak)\b/.test(
      q,
    )
  )
    return {
      message: t(
        'You can explore the studio’s sample records here. Changes to employee records, approvals and invitations are disabled in this preview.',
        'Di demo ini kamu bisa melihat data contoh studio. Perubahan data karyawan, persetujuan, dan undangan dinonaktifkan.',
      ),
    }
  const words = ' ' + q.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
  const named = people.filter((p) =>
    [p.firstName, p.lastName].some((name) => words.includes(' ' + name.toLowerCase() + ' ')),
  )
  const department =
    people.find((p) => q.includes(p.department.toLowerCase()))?.department ||
    (/\bdesain\b/.test(q) ? 'Design' : /\bstrategi\b/.test(q) ? 'Strategy' : undefined)
  const matches = (p: { name: string; department: string }) =>
    (!department || p.department === department) &&
    (!named.length || named.some((n) => n.name === p.name))
  if (/leave|time off|time-off|off today|cuti|izin|libur|away/.test(q)) {
    const { today, leave } = operationsSummary()
    const daily = /today|hari ini/.test(q)
    const status = /pending|menunggu/.test(q)
      ? 'pending'
      : /approved|disetujui/.test(q) || daily
        ? 'approved'
        : undefined
    const rows = leave.filter(
      (p) => matches(p) && (!status || p.status === status) && (!daily || p.scheduledToday),
    )
    const display = (s: string) =>
      id
        ? {
            pending: 'Menunggu',
            approved: 'Disetujui',
            rejected: 'Ditolak',
            cancelled: 'Dibatalkan',
          }[s] || s
        : s[0].toUpperCase() + s.slice(1)
    return wrap(
      t(
        'Here are the matching time-off requests in the studio calendar.',
        'Ini pengajuan cuti dan izin yang sesuai di kalender studio.',
      ),
      {
        title: t('Time off', 'Cuti dan izin'),
        caption: caption + (daily ? ' · ' + today : ''),
        columns: [t('Name', 'Nama'), t('Type', 'Jenis'), t('Dates', 'Tanggal'), 'Status'],
        rows: rows.map((p) => [
          p.name,
          p.type,
          (p.startDate === p.endDate ? p.startDate : p.startDate + ' – ' + p.endDate) +
            (p.startTime && p.endTime ? ' · ' + p.startTime + '–' + p.endTime : ''),
          display(p.status),
        ]),
        bars: groupLabels(rows.map((p) => display(p.status))),
        count: rows.length,
      },
      'Time off',
      'leaves',
    )
  }
  if (/attendan|clock|kehadiran|absensi|hadir|terlambat|late|checked in|masuk/.test(q)) {
    const { today, attendance } = operationsSummary()
    const rows = attendance.filter(
      (p) => matches(p) && (!/terlambat|late/.test(q) || p.lateMinutes > 0),
    )
    return wrap(
      t(
        `Here is today’s attendance in ${studioCity}.`,
        `Ini ringkasan kehadiran hari ini untuk studio ${studioCity}.`,
      ),
      {
        title: t('Studio attendance', 'Kehadiran studio'),
        caption: today + ' · ' + studioTimeZone,
        columns: [
          t('Name', 'Nama'),
          t('Department', 'Departemen'),
          'Status',
          t('Hours worked', 'Jam kerja'),
        ],
        rows: rows.map((p) => [p.name, p.department, p.status, (p.minutes / 60).toFixed(1)]),
        bars: groupLabels(rows.map((p) => p.status)),
        count: rows.length,
      },
      'Attendance',
      'attendance',
    )
  }
  if (/document|dokumen|handover|handbook|checklist|site visit|onboarding/.test(q))
    return {
      message: t(
        'Open Documents for the first-week itinerary, the client site visit brief and the project handover checklist. Each file can be previewed or downloaded.',
        'Di Documents ada panduan minggu pertama, persiapan kunjungan klien, dan daftar periksa serah terima proyek. Kamu bisa membuka atau mengunduh setiap PDF.',
      ),
      sources: source('Documents', 'documents'),
    }
  if (named.length || department) {
    const rows = people.filter(matches)
    return wrap(
      t(
        'Here are the teammates who match your search.',
        'Ini anggota tim yang cocok dengan pencarianmu.',
      ),
      {
        title: department || t('Team directory', 'Direktori tim'),
        caption,
        columns: [t('Name', 'Nama'), t('Role', 'Jabatan'), t('Department', 'Departemen')],
        rows: rows.map((p) => [p.name, p.title, p.department]),
        count: rows.length,
      },
      'Team',
      'team',
    )
  }
  if (
    /headcount|employees|team|staff|people|karyawan|direktori|department|departemen|jumlah|pegawai|anggota|\btim\b/.test(
      q,
    )
  ) {
    const bars = groupLabels(people.map((p) => p.department))
    return wrap(
      t(
        `Acme has ${people.length} teammates across ${bars.length} departments.`,
        `Ada ${people.length} anggota tim di Acme, tersebar di ${bars.length} departemen.`,
      ),
      {
        title: t('Team by department', 'Tim per departemen'),
        caption,
        bars,
        columns: [t('Department', 'Departemen'), t('People', 'Anggota')],
        rows: bars.map((p) => [p.label, String(p.value)]),
        count: bars.length,
      },
      'Team',
      'team',
    )
  }
  return {
    message: t(
      'I can show examples from this studio’s directory, attendance, time off and documents. Try “Who works in Design?” or “Show attendance today.”',
      'Aku bisa bantu lihat contoh data tim, kehadiran, cuti, dan dokumen studio. Coba tanya “Siapa di tim Design?” atau “Tampilkan kehadiran hari ini.”',
    ),
  }
}

function append(
  chatId: string,
  requestId: string,
  prompt: string,
  at = new Date().toISOString(),
  title?: string,
) {
  let entry = chats.get(chatId)
  if (!entry) {
    if (chats.size >= 40)
      chats.delete(
        [...chats.values()].sort((a, b) => a.meta.updatedAt.localeCompare(b.meta.updatedAt))[0].meta
          .id,
      )
    entry = { meta: { id: chatId, title: title || prompt.slice(0, 70), updatedAt: at }, turns: [] }
    chats.set(chatId, entry)
  }
  const previous = entry.turns.find((turn) => turn.id === requestId)
  if (previous) return previous
  const turn: AiTurn = {
    conversationId: chatId,
    id: requestId,
    prompt,
    result: answer(prompt),
    status: 'completed',
    version: 1,
    createdAt: at,
  }
  entry.turns = entry.turns.slice(-29).concat(turn)
  entry.meta.updatedAt = at
  return turn
}

export function demoAi(url: URL, method: string, body: Record<string, unknown>) {
  if (!seeded) {
    seeded = true
    const at = new Date(Date.now() - 3600000).toISOString()
    append(fresh(), fresh(), 'How is our team split across departments?', at, 'Team by department')
    append(fresh(), fresh(), 'Which time-off requests are pending?', at, 'Pending time off')
  }
  const conversations = () =>
    [...chats.values()]
      .map((c) => ({ ...c.meta }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const chatId = String(body.conversationId || url.searchParams.get('conversationId') || '')
  if (method === 'GET') {
    if (url.pathname === '/ai/settings') return settings
    if (url.pathname === '/ai/conversations') return conversations()
    if (url.pathname === '/ai/history') return chats.get(chatId)?.turns || []
    if (url.pathname === '/ai/session')
      return {
        settings,
        conversations: conversations(),
        conversationId: chatId || fresh(),
        turns: chats.get(chatId)?.turns || [],
      }
  }
  if (method === 'POST' && chatId) {
    if (url.pathname === '/ai/message' && typeof body.message === 'string' && body.message.trim())
      return append(chatId, String(body.requestId || fresh()), body.message.trim().slice(0, 2000))
    if (url.pathname === '/ai/conversation-delete') {
      chats.delete(chatId)
      return { ok: true }
    }
    if (url.pathname === '/ai/conversation-rename') {
      const chat = chats.get(chatId)
      if (chat && typeof body.title === 'string' && body.title.trim()) {
        chat.meta.title = body.title.trim().slice(0, 80)
        return { ok: true }
      }
    }
  }
  return Response.json(
    { error: 'This action is unavailable in the sample workspace.' },
    { status: 400 },
  )
}
