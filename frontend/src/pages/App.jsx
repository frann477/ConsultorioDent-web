import { useEffect, useMemo, useState } from 'react'
import AuthScreen from './AuthScreen.jsx'
import Icon from '../components/Icon.jsx'
import { apiRequest } from '../services/api.js'
import { avatarHue, strengthFor } from '../utils/utils.js'
import '../styles/App.css'

// Capa de presentación del frontend: sesión, navegación y coordinación de pantallas.
const today = new Date()
const localDate = (offset = 0) => {
  const date = new Date(today)
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const readSession = () => {
  try {
    return JSON.parse(localStorage.getItem('sonrisa-session') || 'null')
  } catch {
    return null
  }
}

const fetchAppData = async (activeSession) => {
  const activeToken = activeSession.accessToken
  const isAdmin = activeSession.user.role === 'admin'
  const [patientData, doctorData, appointmentData, userData, logData] = await Promise.all([
    apiRequest('/patients', { token: activeToken }),
    apiRequest('/doctors', { token: activeToken }),
    apiRequest('/appointments', { token: activeToken }),
    isAdmin ? apiRequest('/users', { token: activeToken }) : Promise.resolve([]),
    isAdmin ? apiRequest('/access-logs', { token: activeToken }) : Promise.resolve([]),
  ])
  return { patientData, doctorData, appointmentData, userData, logData }
}

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'patients', label: 'Pacientes', icon: 'users' },
  { id: 'doctors', label: 'Doctores', icon: 'tooth' },
  { id: 'appointments', label: 'Citas', icon: 'calendar' },
  { id: 'users', label: 'Usuarios', icon: 'shield', adminOnly: true },
  { id: 'logs', label: 'Bitácora', icon: 'activity', adminOnly: true },
]

function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function formatDate(date) {
  if (!date) return '—'
  return new Date(`${date}T12:00:00`).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function formatTimestamp(timestamp) {
  if (!timestamp) return '—'
  return new Date(timestamp).toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatBrowser(userAgent = '') {
  if (!userAgent || userAgent === 'Desconocido') return 'Desconocido'
  if (userAgent.includes('Edg/')) return 'Microsoft Edge'
  if (userAgent.includes('OPR/') || userAgent.includes('Opera')) return 'Opera'
  if (userAgent.includes('Chrome/')) return 'Google Chrome'
  if (userAgent.includes('Firefox/')) return 'Mozilla Firefox'
  if (userAgent.includes('Safari/') && !userAgent.includes('Chrome/')) return 'Safari'
  return userAgent.slice(0, 32)
}

// Estructura principal: estado local, navegación y selección del módulo visible.
function App() {
  const [users, setUsers] = useState([])
  const [patients, setPatients] = useState([])
  const [doctors, setDoctors] = useState([])
  const [appointments, setAppointments] = useState([])
  const [accessLogs, setAccessLogs] = useState([])
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [page, setPage] = useState('dashboard')
  const [modal, setModal] = useState(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('todas')
  const [mobileNav, setMobileNav] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const token = session?.accessToken

  useEffect(() => {
    let active = true
    const initialize = async () => {
      const savedSession = readSession()
      if (!savedSession?.accessToken) {
        setAuthLoading(false)
        return
      }
      try {
        const user = await apiRequest('/auth/me', { token: savedSession.accessToken })
        const currentSession = { ...savedSession, user }
        const data = await fetchAppData(currentSession)
        if (active) {
          setPatients(data.patientData)
          setDoctors(data.doctorData)
          setAppointments(data.appointmentData)
          setUsers(data.userData)
          setAccessLogs(data.logData)
          setSession(currentSession)
          localStorage.setItem('sonrisa-session', JSON.stringify(currentSession))
        }
      } catch (error) {
        if (active) {
          setAuthError(error.message)
          localStorage.removeItem('sonrisa-session')
          setSession(null)
        }
      } finally {
        if (active) setAuthLoading(false)
      }
    }
    initialize()
    return () => { active = false }
  }, [])

  const handleLogin = async (nextSession) => {
    const data = await fetchAppData(nextSession)
    setPatients(data.patientData)
    setDoctors(data.doctorData)
    setAppointments(data.appointmentData)
    setUsers(data.userData)
    setAccessLogs(data.logData)
    localStorage.setItem('sonrisa-session', JSON.stringify(nextSession))
    setSession(nextSession)
    setAuthError('')
  }

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', token })
    } catch (error) {
      window.alert(`No se pudo registrar la salida: ${error.message}`)
    } finally {
      localStorage.removeItem('sonrisa-session')
      setSession(null)
      setNotificationsOpen(false)
      setPage('dashboard')
    }
  }

  const refreshAccessLogs = async () => {
    if (!token || session?.user?.role !== 'admin') return
    try {
      setAccessLogs(await apiRequest('/access-logs', { token }))
    } catch (error) {
      window.alert(error.message)
    }
  }

  const saveUsers = (nextUsers) => setUsers(nextUsers)
  const savePatients = (nextPatients) => setPatients(nextPatients)
  const saveDoctors = (nextDoctors) => setDoctors(nextDoctors)
  const saveAppointments = (nextAppointments) => setAppointments(nextAppointments)

  const patientMap = useMemo(
    () => Object.fromEntries(patients.filter((p) => !p.deleted).map((patient) => [patient.id, patient])),
    [patients],
  )

  const doctorMap = useMemo(
    () => Object.fromEntries(doctors.filter((d) => !d.deleted).map((doctor) => [doctor.id, doctor])),
    [doctors],
  )

  const activePatients = patients.filter((item) => !item.deleted)
  const activeDoctors = doctors.filter((item) => !item.deleted)
  const activeAppointments = appointments.filter((item) => !item.deleted)

  const todayAppointments = activeAppointments.filter((appointment) => appointment.date === localDate())
  const todayPending = todayAppointments.filter((appointment) => appointment.status === 'pendiente')
  const upcoming = [...activeAppointments]
    .filter((appointment) => appointment.date >= localDate() && appointment.status === 'pendiente')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
  const pendingCount = activeAppointments.filter((appointment) => appointment.status === 'pendiente').length

  const changePage = (nextPage) => {
    setPage(nextPage)
    setQuery('')
    setStatusFilter('todas')
    setMobileNav(false)
    setNotificationsOpen(false)
    if (nextPage === 'logs') {
      void refreshAccessLogs()
    }
  }

  const saveRecord = async (type, record) => {
    const config = {
      patient: { endpoint: 'patients', current: patients, setter: savePatients },
      doctor: { endpoint: 'doctors', current: doctors, setter: saveDoctors },
      appointment: { endpoint: 'appointments', current: appointments, setter: saveAppointments },
    }[type]
    const fields = type === 'patient'
      ? ['name', 'email', 'phone', 'birth', 'notes']
      : type === 'doctor'
        ? ['name', 'specialty', 'email', 'phone', 'available']
        : ['patientId', 'doctorId', 'date', 'time', 'treatment', 'status', 'notes']
    const payload = Object.fromEntries(fields
      .filter((key) => record[key] !== undefined && !(type === 'patient' && key === 'birth' && !record[key]))
      .map((key) => [key, record[key]]))
    try {
      const saved = await apiRequest(`/` + config.endpoint + (record.id ? `/${record.id}` : ''), {
        method: record.id ? 'PUT' : 'POST',
        token,
        body: JSON.stringify(payload),
      })
      const nextRecords = record.id
        ? config.current.map((item) => (item.id === saved.id ? saved : item))
        : [...config.current, saved]
      config.setter(nextRecords)
      setModal(null)
    } catch (error) {
      window.alert(error.message)
    }
  }

  const removeRecord = async (type, id) => {
    const config = {
      patient: { endpoint: 'patients', current: patients, setter: savePatients },
      doctor: { endpoint: 'doctors', current: doctors, setter: saveDoctors },
      appointment: { endpoint: 'appointments', current: appointments, setter: saveAppointments },
    }[type]
    if (!window.confirm('¿Seguro que deseas desactivar este registro?')) return
    try {
      await apiRequest(`/${config.endpoint}/${id}`, { method: 'DELETE', token })
      const nextRecords = config.current.map((item) => (item.id === id ? { ...item, deleted: true } : item))
      config.setter(nextRecords)
      setModal(null)
    } catch (error) {
      window.alert(error.message)
    }
  }

  const setAppointmentStatus = async (id, status) => {
    try {
      const updated = await apiRequest(`/appointments/${id}/status`, { method: 'PATCH', token, body: JSON.stringify({ status }) })
      saveAppointments(appointments.map((item) => (item.id === id ? updated : item)))
    } catch (error) {
      window.alert(error.message)
    }
  }

  const downloadReport = async () => {
    try {
      const file = await apiRequest('/reports/appointments.pdf', { token })
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = 'reporte-citas.pdf'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      window.alert(error.message)
    }
  }

  if (authLoading) return <div className="auth-page"><p className="welcome-subtitle">Conectando con el sistema…</p></div>
  if (!session?.accessToken) return <><AuthScreen onLogin={handleLogin} />{authError && <p className="auth-startup-error">{authError}</p>}</>

  const pageTitle = {
    dashboard: 'Dashboard',
    patients: 'Pacientes',
    doctors: 'Doctores',
    appointments: 'Citas',
    users: 'Usuarios',
    logs: 'Bitácora de accesos',
  }[page]

  const isAdmin = session.user.role === 'admin'

  return (
    <div className="app-shell">
      {mobileNav && <button className="nav-scrim" aria-label="Cerrar menú" onClick={() => setMobileNav(false)} />}

      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Icon name="tooth" size={23} /></div>
          <div>
            <strong>sonrisa<span>.</span></strong>
            <small>CLÍNICA DENTAL</small>
          </div>
        </div>

        <div className="nav-caption">MENÚ PRINCIPAL</div>
        <nav className="main-nav" aria-label="Menú principal">
          {navItems.filter((item) => !item.adminOnly || isAdmin).map((item) => (
            <button key={item.id} className={`nav-link ${page === item.id ? 'active' : ''}`} onClick={() => changePage(item.id)}>
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === 'appointments' && <span className="nav-count">{todayAppointments.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><Icon name="activity" size={18} /></div>
            <strong>Estado del sistema</strong>
            <p>Monitoreo de citas, pacientes y seguridad activa.</p>
            <button onClick={() => changePage(isAdmin ? 'logs' : 'appointments')}>
              {isAdmin ? 'Ver bitácora' : 'Ir a agenda'} <Icon name="arrow" size={15} />
            </button>
          </div>

          <div className="profile">
            <div className="profile-avatar">{initials(session.user.name)}</div>
            <div className="profile-info">
              <strong>{session.user.name}</strong>
              <span>{isAdmin ? 'Administrador' : 'Recepción'}</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" aria-label="Abrir menú" onClick={() => setMobileNav(true)}>
              <Icon name="menu" />
            </button>
            <div className="breadcrumb">
              <span>Clínica</span>
              <Icon name="chevron" size={15} />
              <strong>{pageTitle}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="today-label"><span className="today-dot" />{today.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <div className="notification-wrap">
              <button
                className="icon-button notification-button"
                aria-label="Notificaciones"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Icon name="bell" size={19} />
                {todayPending.length > 0 && <i />}
              </button>
              {notificationsOpen && (
                <div className="notification-popover" role="region" aria-label="Pendientes de hoy">
                  <strong>Agenda de hoy</strong>
                  <p>
                    {todayPending.length
                      ? `Tienes ${todayPending.length} cita(s) pendiente(s) por atender hoy.`
                      : 'No hay citas pendientes para hoy.'}
                  </p>
                  <button className="text-button" onClick={() => changePage('appointments')}>
                    Ver citas <Icon name="arrow" size={14} />
                  </button>
                </div>
              )}
            </div>
            <div className="top-avatar" title={session.user.name}>{initials(session.user.name)}</div>
            <button className="button button-quiet logout-button" onClick={handleLogout} title="Cerrar sesión">
              <Icon name="logout" size={16} />
              <span>Salir</span>
            </button>
          </div>
        </header>

        <div className="page-content">
          {page === 'dashboard' && (
            <Dashboard
              patients={activePatients}
              doctors={activeDoctors}
              appointments={activeAppointments}
              todayAppointments={todayAppointments}
              upcoming={upcoming}
              pendingCount={pendingCount}
              patientMap={patientMap}
              doctorMap={doctorMap}
              session={session.user}
              onPage={changePage}
              onAdd={() => setModal({ type: 'appointment' })}
              onStatus={setAppointmentStatus}
              onReport={downloadReport}
            />
          )}

          {page === 'patients' && (
            <PatientsPage
              data={activePatients}
              query={query}
              setQuery={setQuery}
              appointments={activeAppointments}
              onAdd={() => setModal({ type: 'patient' })}
              onEdit={(record) => setModal({ type: 'patient', record })}
              onDelete={(id) => removeRecord('patient', id)}
              onView={(record) => setModal({ type: 'patient-detail', record })}
            />
          )}

          {page === 'doctors' && (
            <DoctorsPage
              data={activeDoctors}
              query={query}
              setQuery={setQuery}
              appointments={activeAppointments}
              canManage={isAdmin}
              onAdd={() => setModal({ type: 'doctor' })}
              onEdit={(record) => setModal({ type: 'doctor', record })}
              onDelete={(id) => removeRecord('doctor', id)}
            />
          )}

          {page === 'appointments' && (
            <AppointmentsPage
              appointments={activeAppointments}
              patientMap={patientMap}
              doctorMap={doctorMap}
              query={query}
              setQuery={setQuery}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              onAdd={() => setModal({ type: 'appointment' })}
              onEdit={(record) => setModal({ type: 'appointment', record })}
              onDelete={(id) => removeRecord('appointment', id)}
              onStatus={setAppointmentStatus}
              onReport={downloadReport}
            />
          )}

          {page === 'users' && isAdmin && (
            <UsersPage
              users={users.filter((item) => item.status !== 'disabled')}
              onAdd={() => setModal({ type: 'user' })}
              onEdit={(record) => setModal({ type: 'user', record })}
              onDelete={async (id) => {
                if (!window.confirm('¿Desactivar este usuario?')) return
                try {
                  await apiRequest(`/users/${id}`, { method: 'DELETE', token })
                  saveUsers(users.filter((item) => item.id !== id))
                } catch (error) {
                  window.alert(error.message)
                }
              }}
            />
          )}

          {page === 'logs' && isAdmin && (
            <AccessLogsPage
              logs={accessLogs}
              query={query}
              setQuery={setQuery}
              eventFilter={statusFilter}
              setEventFilter={setStatusFilter}
              onRefresh={refreshAccessLogs}
            />
          )}
        </div>
      </main>

      {modal && (
        <Modal
          modal={modal}
          patients={activePatients}
          doctors={activeDoctors}
          appointments={activeAppointments}
          doctorMap={doctorMap}
          onClose={() => setModal(null)}
          onSave={(type, record) => {
            if (type === 'user') {
              const password = record.password || ''
              const strength = password ? strengthFor(password) : null
              if (!record.id && (!strength || strength.level === 'weak')) {
                window.alert('La contraseña es débil. Debe ser intermedia o fuerte.')
                return
              }

              const payload = {
                name: record.name,
                email: record.email,
                role: record.role,
                ...(password ? { password } : {}),
              }
              apiRequest(`/users${record.id ? `/${record.id}` : ''}`, {
                method: record.id ? 'PUT' : 'POST',
                token,
                body: JSON.stringify(payload),
              }).then((saved) => {
                saveUsers(record.id ? users.map((item) => item.id === saved.id ? saved : item) : [...users, saved])
                setModal(null)
              }).catch((error) => window.alert(error.message))
              return
            }

            saveRecord(type, record)
          }}
          onDelete={(type, id) => removeRecord(type, id)}
          onEdit={(type, record) => setModal({ type, record })}
        />
      )}
    </div>
  )
}

// Módulo de panel: métricas, agenda de hoy y próximas citas.
// Dashboard: resumen de actividad, agenda próxima, estados y descarga del reporte.
function Dashboard({ patients, doctors, appointments, todayAppointments, upcoming, pendingCount, patientMap, doctorMap, session, onPage, onAdd, onStatus, onReport }) {
  const stats = [
    { label: 'Pacientes', value: patients.length, change: 'Activos en directorio', icon: 'users', color: 'mint' },
    { label: 'Doctores', value: doctors.length, change: `${doctors.filter((doctor) => doctor.available).length} disponibles`, icon: 'tooth', color: 'lavender' },
    { label: 'Citas hoy', value: todayAppointments.length, change: `${todayAppointments.filter((item) => item.status === 'pendiente').length} pendientes`, icon: 'calendar', color: 'peach' },
    { label: 'Pendientes', value: pendingCount, change: 'Por atender', icon: 'clock', color: 'blue' },
  ]

  return (
    <>
      <section className="welcome-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />SISTEMA CLÍNICA</div>
          <h1>Buenos días, {session?.name || 'Usuario'} <span className="wave">✦</span></h1>
          <p className="welcome-subtitle">Resumen general del día.</p>
        </div>
        <button className="button button-primary" onClick={onAdd}><Icon name="plus" size={18} /> Agendar cita</button>
      </section>

      <section className="stats-grid" aria-label="Resumen del sistema">
        {stats.map((stat) => (
          <article className="stat-card" key={stat.label}>
            <div className={`stat-icon ${stat.color}`}><Icon name={stat.icon} size={20} /></div>
            <div className="stat-value">{stat.value}</div>
            <div className="stat-label">{stat.label}</div>
            <div className="stat-foot"><span className="stat-indicator"><Icon name="activity" size={14} /></span>{stat.change}</div>
          </article>
        ))}
      </section>

      <div className="dashboard-grid">
        <section className="panel today-panel">
          <div className="panel-header">
            <div>
              <div className="today-title-row">
                <h2>Agenda de hoy</h2>
                <span className="today-pill">HOY</span>
              </div>
              <p>{today.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            </div>
            <button className="text-button" onClick={() => onPage('appointments')}>Ver agenda <Icon name="arrow" size={15} /></button>
          </div>

          {todayAppointments.length ? (
            <div className="today-list">
              {todayAppointments.slice().sort((a, b) => a.time.localeCompare(b.time)).map((item) => (
                <div className="today-appointment" key={item.id}>
                  <div className="appointment-time">{item.time}<span /></div>
                  <div className="mini-avatar" style={{ '--avatar-hue': avatarHue(item.patientId) }}>{initials(patientMap[item.patientId]?.name)}</div>
                  <div className="appointment-person">
                    <strong>{patientMap[item.patientId]?.name || 'Paciente eliminado'}</strong>
                    <span>{item.treatment} · {doctorMap[item.doctorId]?.name || 'Sin odontólogo'}</span>
                  </div>
                  <StatusBadge status={item.status} />
                  {item.status === 'pendiente' && (
                    <button className="complete-button" title="Marcar como atendida" onClick={() => onStatus(item.id, 'atendida')}>
                      <Icon name="check" size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No hay citas para hoy" text="Tu agenda está libre por ahora." />
          )}

          <button className="add-appointment-link" onClick={onAdd}><span><Icon name="plus" size={16} /></span> Agregar una cita</button>
        </section>

        <section className="panel activity-panel">
          <div className="panel-header">
            <div><h2>Estado de citas</h2><p>Distribución actual</p></div>
            <div className="activity-icon"><Icon name="activity" size={18} /></div>
          </div>
          <div className="activity-total">{appointments.length}<span> citas registradas</span></div>
          <div className="activity-bars" role="img" aria-label="Gráfico estadístico de citas por estado">
            {[
              { label: 'Atendidas', status: 'atendida', dot: 'done-dot', fill: 'done-fill' },
              { label: 'Pendientes', status: 'pendiente', dot: 'pending-dot', fill: 'pending-fill' },
              { label: 'Canceladas', status: 'cancelada', dot: 'cancelled-dot', fill: 'cancelled-fill' },
            ].map((item) => {
              const count = appointments.filter((appointment) => appointment.status === item.status).length
              const width = appointments.length ? Math.round((count / appointments.length) * 100) : 0
              return (
                <div key={item.status}>
                  <div className="activity-label">
                    <i className={`legend-dot ${item.dot}`} />
                    <span>{item.label}</span>
                    <strong>{count} <small>({width}%)</small></strong>
                  </div>
                  <div className="bar-track"><div className={`bar-fill ${item.fill}`} style={{ width: `${width}%` }} /></div>
                </div>
              )
            })}
          </div>
          <button className="button button-outline report-button" onClick={onReport}>
            <Icon name="download" size={16} /> Descargar reporte PDF
          </button>
        </section>
      </div>

      <section className="panel upcoming-panel">
        <div className="panel-header">
          <div><h2>Próximas citas</h2><p>Programadas</p></div>
          <button className="text-button" onClick={() => onPage('appointments')}>Ver todas <Icon name="arrow" size={15} /></button>
        </div>

        {upcoming.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PACIENTE</th><th>FECHA</th><th>DOCTOR</th><th>TRATAMIENTO</th><th>ESTADO</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.slice(0, 4).map((item) => (
                  <tr key={item.id}>
                    <td><div className="table-person"><div className="mini-avatar" style={{ '--avatar-hue': avatarHue(item.patientId) }}>{initials(patientMap[item.patientId]?.name)}</div><strong>{patientMap[item.patientId]?.name || 'Paciente eliminado'}</strong></div></td>
                    <td><strong className="date-primary">{item.date === localDate() ? 'Hoy' : formatDate(item.date)}</strong><span className="date-secondary">{item.time} h</span></td>
                    <td>{doctorMap[item.doctorId]?.name || 'Sin asignar'}</td>
                    <td>{item.treatment}</td>
                    <td><StatusBadge status={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin próximas citas" text="Agenda una cita para verla aquí." />
        )}
      </section>
    </>
  )
}

// Módulo de pacientes: directorio, búsqueda e historial de atención.
function PatientsPage({ data, query, setQuery, appointments, onAdd, onEdit, onDelete, onView }) {
  const filtered = data.filter((item) => `${item.name} ${item.email} ${item.phone}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />DIRECTORIO</div>
          <h1>Pacientes</h1>
          <p className="welcome-subtitle">Control de información, contacto e historial clínico.</p>
        </div>
        <button className="button button-primary" onClick={onAdd}><Icon name="plus" size={18} /> Registrar paciente</button>
      </section>

      <div className="directory-summary">
        <div className="summary-icon mint"><Icon name="users" size={21} /></div>
        <div><strong>{data.length}</strong><span>pacientes activos</span></div>
        <div className="summary-available"><span />Haz clic en un paciente para ver su historial</div>
      </div>

      <section className="panel directory-panel">
        <div className="directory-toolbar">
          <div><h2>Listado de pacientes</h2><p>{filtered.length} registros</p></div>
          <label className="search-box"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre, correo o teléfono..." /></label>
        </div>

        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PACIENTE</th><th>TELÉFONO</th><th>NACIMIENTO</th><th>ÚLTIMA VISITA</th><th>ACCIONES</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => {
                  const patientVisits = appointments.filter((item) => item.patientId === record.id)
                  const lastVisit = patientVisits.filter((item) => item.status === 'atendida').sort((a, b) => b.date.localeCompare(a.date))[0]
                  return (
                    <tr key={record.id}>
                      <td>
                        <button className="table-person person-button" onClick={() => onView(record)}>
                          <div className="mini-avatar" style={{ '--avatar-hue': avatarHue(record.id) }}>{initials(record.name)}</div>
                          <span><strong>{record.name}</strong><small>{record.email}</small></span>
                        </button>
                      </td>
                      <td><span className="contact-text"><Icon name="phone" size={15} />{record.phone}</span></td>
                      <td>{formatDate(record.birth)}</td>
                      <td>
                        {lastVisit ? (
                          <div>
                            <strong className="date-primary">{formatDate(lastVisit.date)}</strong>
                            <span className="date-secondary">{patientVisits.length} cita(s) registradas</span>
                          </div>
                        ) : (
                          <span className="muted-text">{patientVisits.length ? `${patientVisits.length} programada(s)` : 'Sin visitas'}</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button title="Ver detalle" onClick={() => onView(record)}><Icon name="search" size={16} /></button>
                          <button title="Editar" onClick={() => onEdit(record)}><Icon name="edit" size={16} /></button>
                          <button title="Desactivar" className="delete-action" onClick={() => onDelete(record.id)}><Icon name="trash" size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No hay pacientes" text="Agrega registros para empezar." />
        )}
      </section>
    </>
  )
}

// Módulo de doctores: directorio de especialistas y disponibilidad.
function DoctorsPage({ data, query, setQuery, appointments, canManage, onAdd, onEdit, onDelete }) {
  const filtered = data.filter((item) => `${item.name} ${item.specialty} ${item.email} ${item.phone}`.toLowerCase().includes(query.toLowerCase()))
  const availableCount = data.filter((item) => item.available).length

  return (
    <>
      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />EQUIPO MÉDICO</div>
          <h1>Doctores</h1>
          <p className="welcome-subtitle">Especialidades, contacto y disponibilidad para citas.</p>
        </div>
        {canManage && (
          <button className="button button-primary" onClick={onAdd}><Icon name="plus" size={18} /> Registrar doctor</button>
        )}
      </section>

      <div className="directory-summary">
        <div className="summary-icon lavender"><Icon name="tooth" size={21} /></div>
        <div><strong>{data.length}</strong><span>doctores activos</span></div>
        <div className="summary-available"><span />{availableCount} disponibles hoy</div>
      </div>

      <section className="panel directory-panel">
        <div className="directory-toolbar">
          <div><h2>Listado de doctores</h2><p>{filtered.length} registros</p></div>
          <label className="search-box"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar doctor o especialidad..." /></label>
        </div>

        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>DOCTOR</th><th>ESPECIALIDAD</th><th>TELÉFONO</th><th>DISPONIBILIDAD</th><th>CITAS</th>{canManage && <th>ACCIONES</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((doctor) => {
                  const totalAppointments = appointments.filter((item) => item.doctorId === doctor.id).length
                  return (
                    <tr key={doctor.id}>
                      <td>
                        <div className="table-person">
                          <div className="mini-avatar" style={{ '--avatar-hue': avatarHue(doctor.id) }}>{initials(doctor.name)}</div>
                          <span><strong>{doctor.name}</strong><small>{doctor.email}</small></span>
                        </div>
                      </td>
                      <td><span className="specialty-pill">{doctor.specialty}</span></td>
                      <td><span className="contact-text"><Icon name="phone" size={15} />{doctor.phone}</span></td>
                      <td>
                        <span className={`availability ${doctor.available ? 'available' : 'unavailable'}`}>
                          <i />{doctor.available ? 'Disponible' : 'No disponible'}
                        </span>
                      </td>
                      <td><strong>{totalAppointments}</strong></td>
                      {canManage && (
                        <td>
                          <div className="row-actions">
                            <button title="Editar" onClick={() => onEdit(doctor)}><Icon name="edit" size={16} /></button>
                            <button title="Desactivar" className="delete-action" onClick={() => onDelete(doctor.id)}><Icon name="trash" size={16} /></button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No hay doctores" text="Registra un especialista para empezar." />
        )}
      </section>
    </>
  )
}

// Módulo de citas: agenda, filtros y actualización de estados.
function AppointmentsPage({ appointments, patientMap, doctorMap, query, setQuery, statusFilter, setStatusFilter, onAdd, onEdit, onDelete, onStatus, onReport }) {
  const filtered = [...appointments]
    .filter((item) => {
      const searchText = `${patientMap[item.patientId]?.name || ''} ${doctorMap[item.doctorId]?.name || ''} ${item.treatment}`.toLowerCase()
      return searchText.includes(query.toLowerCase()) && (statusFilter === 'todas' || item.status === statusFilter)
    })
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))

  return (
    <>
      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />AGENDA</div>
          <h1>Gestión de citas</h1>
          <p className="welcome-subtitle">Organiza visitas, tratamientos y seguimiento de estados.</p>
        </div>
        <div className="heading-actions">
          <button className="button button-outline" onClick={onReport}><Icon name="download" size={16} /> Reporte PDF</button>
          <button className="button button-primary" onClick={onAdd}><Icon name="plus" size={18} /> Agendar cita</button>
        </div>
      </section>

      <div className="appointment-stats">
        <div><span className="small-stat-icon peach"><Icon name="calendar" size={19} /></span><strong>{appointments.filter((item) => item.date === localDate()).length}</strong><span>Citas hoy</span></div>
        <div><span className="small-stat-icon blue"><Icon name="clock" size={19} /></span><strong>{appointments.filter((item) => item.status === 'pendiente').length}</strong><span>Pendientes</span></div>
        <div><span className="small-stat-icon mint"><Icon name="check" size={19} /></span><strong>{appointments.filter((item) => item.status === 'atendida').length}</strong><span>Atendidas</span></div>
        <div><span className="small-stat-icon rose"><Icon name="close" size={19} /></span><strong>{appointments.filter((item) => item.status === 'cancelada').length}</strong><span>Canceladas</span></div>
      </div>

      <section className="panel directory-panel">
        <div className="directory-toolbar">
          <div><h2>Agenda de citas</h2><p>{filtered.length} citas</p></div>
          <div className="appointment-filters">
            <label className="search-box"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar paciente, doctor o tratamiento..." /></label>
            <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="todas">Todos los estados</option>
              <option value="pendiente">Pendiente</option>
              <option value="atendida">Atendida</option>
              <option value="cancelada">Cancelada</option>
            </select>
          </div>
        </div>

        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PACIENTE</th><th>FECHA Y HORA</th><th>DOCTOR</th><th>TRATAMIENTO</th><th>ESTADO</th><th>ACCIONES</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="table-person">
                        <div className="mini-avatar" style={{ '--avatar-hue': avatarHue(item.patientId) }}>{initials(patientMap[item.patientId]?.name)}</div>
                        <span>
                          <strong>{patientMap[item.patientId]?.name || 'Paciente eliminado'}</strong>
                          {item.notes && <small>{item.notes}</small>}
                        </span>
                      </div>
                    </td>
                    <td><strong className="date-primary">{item.date === localDate() ? 'Hoy' : formatDate(item.date)}</strong><span className="date-secondary">{item.time} h</span></td>
                    <td>{doctorMap[item.doctorId]?.name || 'Sin asignar'}</td>
                    <td><strong className="treatment-name">{item.treatment}</strong></td>
                    <td>
                      <select className={`status-select status-${item.status}`} value={item.status} onChange={(event) => onStatus(item.id, event.target.value)}>
                        <option value="pendiente">Pendiente</option>
                        <option value="atendida">Atendida</option>
                        <option value="cancelada">Cancelada</option>
                      </select>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button title="Editar" onClick={() => onEdit(item)}><Icon name="edit" size={16} /></button>
                        <button title="Desactivar" className="delete-action" onClick={() => onDelete(item.id)}><Icon name="trash" size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No hay citas" text="Ajusta filtros o agenda una nueva cita." />
        )}
      </section>
    </>
  )
}

// Módulo de usuarios: administración de cuentas y permisos.
function UsersPage({ users, onAdd, onEdit, onDelete }) {
  const [query, setQuery] = useState('')
  const filtered = users.filter((item) => `${item.name} ${item.email} ${item.role}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />ACCESO</div>
          <h1>Usuarios</h1>
          <p className="welcome-subtitle">Gestión de cuentas y permisos.</p>
        </div>
        <button className="button button-primary" onClick={onAdd}><Icon name="plus" size={18} /> Nuevo usuario</button>
      </section>

      <section className="panel directory-panel">
        <div className="directory-toolbar">
          <div><h2>Usuarios del sistema</h2><p>{filtered.length} registros</p></div>
          <label className="search-box"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar usuario o correo..." /></label>
        </div>

        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>USUARIO</th><th>ROL</th><th>ESTADO</th><th>ACCIONES</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="table-person">
                        <div className="mini-avatar" style={{ '--avatar-hue': avatarHue(user.id) }}>{initials(user.name)}</div>
                        <span><strong>{user.name}</strong><small>{user.email}</small></span>
                      </div>
                    </td>
                    <td><span className={`role-pill role-${user.role}`}>{user.role === 'admin' ? 'Administrador' : 'Recepción'}</span></td>
                    <td><span className={`status-badge status-${user.status === 'active' ? 'atendida' : 'cancelada'}`}><i />{user.status === 'active' ? 'Activo' : 'Inactivo'}</span></td>
                    <td>
                      <div className="row-actions">
                        <button title="Editar" onClick={() => onEdit(user)}><Icon name="edit" size={16} /></button>
                        <button title="Desactivar" className="delete-action" onClick={() => onDelete(user.id)}><Icon name="trash" size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin usuarios" text="Crea el primer usuario" />
        )}
      </section>
    </>
  )
}

// Módulo de bitácora: auditoría de ingresos, salidas e intentos fallidos.
function AccessLogsPage({ logs, query, setQuery, eventFilter, setEventFilter, onRefresh }) {
  const filtered = logs.filter((item) => {
    const matchesQuery = `${item.username} ${item.ip} ${item.browser}`.toLowerCase().includes(query.toLowerCase())
    const matchesEvent = eventFilter === 'todas' || item.event === eventFilter
    return matchesQuery && matchesEvent
  })

  const eventLabel = { ingreso: 'Ingreso', salida: 'Salida', fallido: 'Fallido' }
  const eventStyle = { ingreso: 'atendida', salida: 'pendiente', fallido: 'cancelada' }

  return (
    <>
      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />AUDITORÍA</div>
          <h1>Bitácora de accesos</h1>
          <p className="welcome-subtitle">Registro de ingresos, salidas e intentos fallidos al sistema.</p>
        </div>
        <button className="button button-outline" onClick={onRefresh}><Icon name="refresh" size={16} /> Actualizar</button>
      </section>

      <div className="appointment-stats">
        <div><span className="small-stat-icon blue"><Icon name="activity" size={19} /></span><strong>{logs.length}</strong><span>Eventos totales</span></div>
        <div><span className="small-stat-icon mint"><Icon name="check" size={19} /></span><strong>{logs.filter((item) => item.event === 'ingreso').length}</strong><span>Ingresos</span></div>
        <div><span className="small-stat-icon peach"><Icon name="logout" size={19} /></span><strong>{logs.filter((item) => item.event === 'salida').length}</strong><span>Salidas</span></div>
        <div><span className="small-stat-icon rose"><Icon name="close" size={19} /></span><strong>{logs.filter((item) => item.event === 'fallido').length}</strong><span>Intentos fallidos</span></div>
      </div>

      <section className="panel directory-panel">
        <div className="directory-toolbar">
          <div><h2>Historial de accesos</h2><p>{filtered.length} registros</p></div>
          <div className="appointment-filters">
            <label className="search-box"><Icon name="search" size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar usuario, IP o navegador..." /></label>
            <select className="filter-select" value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}>
              <option value="todas">Todos los eventos</option>
              <option value="ingreso">Ingreso</option>
              <option value="salida">Salida</option>
              <option value="fallido">Fallido</option>
            </select>
          </div>
        </div>

        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>USUARIO</th><th>EVENTO</th><th>IP</th><th>NAVEGADOR</th><th>FECHA Y HORA</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.username}</strong></td>
                    <td><span className={`status-badge status-${eventStyle[item.event] || 'pendiente'}`}><i />{eventLabel[item.event] || item.event}</span></td>
                    <td><code className="ip-badge">{item.ip || 'Local'}</code></td>
                    <td title={item.browser}>{formatBrowser(item.browser)}</td>
                    <td>{formatTimestamp(item.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin registros de acceso" text="Los inicios y cierres de sesión aparecerán aquí." />
        )}
      </section>
    </>
  )
}

function StatusBadge({ status }) {
  const labels = { pendiente: 'Pendiente', atendida: 'Atendida', cancelada: 'Cancelada' }
  return <span className={`status-badge status-${status}`}><i />{labels[status] || status}</span>
}

function EmptyState({ title, text }) {
  return <div className="empty-state"><div className="empty-icon"><Icon name="calendar" size={23} /></div><strong>{title}</strong><p>{text}</p></div>
}

// Formularios y fichas de detalle compartidos por los módulos de gestión.
function Modal({ modal, patients, doctors, appointments, doctorMap, onClose, onSave, onDelete, onEdit }) {
  const detail = modal.type.endsWith('-detail')
  const type = modal.type.replace('-detail', '')
  const record = modal.record
  const [error, setError] = useState('')

  const initialForm = () => {
    if (type === 'user') {
      return record ? { ...record, password: '' } : { name: '', email: '', password: '', role: 'secretary' }
    }
    if (type === 'appointment') {
      return record ? { ...record } : { patientId: patients[0]?.id || '', doctorId: doctors[0]?.id || '', date: localDate(), time: '09:00', treatment: '', status: 'pendiente', notes: '' }
    }
    if (type === 'doctor') {
      return record ? { ...record } : { name: '', specialty: '', email: '', phone: '', available: true }
    }
    return record ? { ...record } : { name: '', email: '', phone: '', birth: '', notes: '' }
  }

  const [form, setForm] = useState(initialForm)

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const submit = (event) => {
    event.preventDefault()

    if (type === 'user') {
      const required = record ? ['name', 'email'] : ['name', 'email', 'password']
      const invalid = required.some((key) => !String(form[key] || '').trim())
      if (invalid) {
        setError(record ? 'Completa el nombre y el correo.' : 'Completa nombre, correo y contraseña.')
        return
      }
      const strength = form.password ? strengthFor(form.password) : null
      if (form.password && strength.level === 'weak') {
        setError('La contraseña es débil. Usa una más fuerte.')
        return
      }
      onSave(type, { ...form })
      return
    }

    const required = type === 'appointment' ? ['patientId', 'doctorId', 'date', 'time', 'treatment'] : type === 'doctor' ? ['name', 'specialty', 'email', 'phone'] : ['name', 'email', 'phone']
    if (required.some((key) => !String(form[key] || '').trim())) {
      setError('Completa todos los campos obligatorios.')
      return
    }

    onSave(type, { ...form })
  }

  const passwordData = form.password ? strengthFor(form.password) : null
  const patientHistory = detail && type === 'patient'
    ? appointments.filter((item) => item.patientId === record.id).sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
    : []

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className={`modal-card ${detail ? 'detail-modal' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-header">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" />SONRISA</div>
            <h2 id="modal-title">{detail ? 'Ficha del paciente' : type === 'user' ? (record ? 'Editar usuario' : 'Nuevo usuario') : type === 'appointment' ? (record ? 'Editar cita' : 'Nueva cita') : type === 'doctor' ? (record ? 'Editar doctor' : 'Nuevo doctor') : (record ? 'Editar paciente' : 'Nuevo paciente')}</h2>
          </div>
          <button className="icon-button" aria-label="Cerrar" onClick={onClose}><Icon name="close" /></button>
        </div>

        {detail ? (
          <div className="detail-content">
            <div className="detail-profile">
              <div className="detail-avatar" style={{ '--avatar-hue': avatarHue(record.id) }}>{initials(record.name)}</div>
              <div>
                <h3>{record.name}</h3>
                <span>{record.specialty || record.role || 'Paciente registrado'}</span>
              </div>
              <button className="button button-outline" onClick={() => onEdit(type, record)}><Icon name="edit" size={15} /> Editar</button>
            </div>

            <div className="detail-info-grid">
              <div><span><Icon name="mail" size={15} /> Correo</span><strong>{record.email}</strong></div>
              <div><span><Icon name="phone" size={15} /> Teléfono</span><strong>{record.phone || '—'}</strong></div>
              {type === 'patient' && <div><span><Icon name="calendar" size={15} /> Nacimiento</span><strong>{formatDate(record.birth)}</strong></div>}
              {type === 'doctor' && <div><span><Icon name="tooth" size={15} /> Especialidad</span><strong>{record.specialty}</strong></div>}
            </div>

            {type === 'patient' && record.notes && <div className="detail-notes"><span>NOTAS CLÍNICAS</span><p>{record.notes}</p></div>}

            {type === 'patient' && (
              <>
                <div className="history-heading">
                  <div><h3>Historial de citas</h3><p>Visitas registradas</p></div>
                  <span>{patientHistory.length}</span>
                </div>
                {patientHistory.length ? (
                  <div className="history-list">
                    {patientHistory.map((item) => {
                      const itemDate = new Date(`${item.date}T12:00:00`)
                      return (
                        <div className="history-row" key={item.id}>
                          <div className="history-date">
                            <strong>{itemDate.getDate()}</strong>
                            <span>{itemDate.toLocaleDateString('es-MX', { month: 'short' })}</span>
                          </div>
                          <div className="history-description">
                            <strong>{item.treatment}</strong>
                            <span>{item.time} h · {doctorMap[item.doctorId]?.name || 'Sin asignar'}</span>
                          </div>
                          <StatusBadge status={item.status} />
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="muted-text">Este paciente aún no tiene citas registradas.</p>
                )}
              </>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="record-form">
            {type === 'user' && (
              <>
                <div className="form-grid">
                  <label className="form-field"><span>Nombre *</span><input required minLength="2" maxLength="100" value={form.name || ''} onChange={(event) => update('name', event.target.value)} placeholder="Ej. Ana López" /></label>
                  <label className="form-field"><span>Rol *</span>
                    <select value={form.role || 'secretary'} onChange={(event) => update('role', event.target.value)}>
                      <option value="admin">Administrador</option>
                      <option value="secretary">Recepción</option>
                    </select>
                  </label>
                </div>
                <label className="form-field"><span>Correo *</span><input type="email" required maxLength="254" value={form.email || ''} onChange={(event) => update('email', event.target.value)} /></label>
                <label className="form-field"><span>Contraseña {record ? '(opcional)' : '*'}</span><input type="password" minLength="8" maxLength="128" value={form.password || ''} onChange={(event) => update('password', event.target.value)} placeholder={record ? 'Déjala vacía para conservarla' : 'Crea una contraseña'} required={!record} /></label>
                {passwordData && (
                  <div className="password-meter">
                    <div className={`meter ${passwordData.level}`} />
                    <small>{passwordData.label}</small>
                  </div>
                )}
              </>
            )}

            {type === 'appointment' && (
              <>
                <div className="form-grid">
                  <label className="form-field"><span>Paciente *</span>
                    <select required value={form.patientId || ''} onChange={(event) => update('patientId', event.target.value)}>
                      <option value="">Selecciona paciente</option>
                      {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.name}</option>)}
                    </select>
                  </label>
                  <label className="form-field"><span>Doctor *</span>
                    <select required value={form.doctorId || ''} onChange={(event) => update('doctorId', event.target.value)}>
                      <option value="">Selecciona doctor</option>
                      {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
                    </select>
                  </label>
                  <label className="form-field"><span>Fecha *</span><input type="date" required value={form.date || ''} onChange={(event) => update('date', event.target.value)} /></label>
                  <label className="form-field"><span>Hora *</span><input type="time" required value={form.time || ''} onChange={(event) => update('time', event.target.value)} /></label>
                </div>
                <label className="form-field"><span>Tratamiento *</span><input required minLength="2" maxLength="120" value={form.treatment || ''} onChange={(event) => update('treatment', event.target.value)} /></label>
                <label className="form-field"><span>Estado</span>
                  <select value={form.status || 'pendiente'} onChange={(event) => update('status', event.target.value)}>
                    <option value="pendiente">Pendiente</option>
                    <option value="atendida">Atendida</option>
                    <option value="cancelada">Cancelada</option>
                  </select>
                </label>
                <label className="form-field"><span>Notas</span><textarea rows="3" value={form.notes || ''} onChange={(event) => update('notes', event.target.value)} /></label>
              </>
            )}

            {/* Formulario del módulo de doctores: contacto, especialidad y disponibilidad. */}
            {type === 'doctor' && (
              <>
                <div className="form-grid">
                  <label className="form-field"><span>Nombre *</span><input required minLength="2" maxLength="100" value={form.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
                  <label className="form-field"><span>Especialidad *</span><input required minLength="2" maxLength="100" value={form.specialty || ''} onChange={(event) => update('specialty', event.target.value)} /></label>
                  <label className="form-field"><span>Correo *</span><input required type="email" maxLength="254" value={form.email || ''} onChange={(event) => update('email', event.target.value)} /></label>
                  <label className="form-field"><span>Teléfono *</span><input required pattern="(?=.*[0-9])[+0-9 ()-]{7,25}" maxLength="25" value={form.phone || ''} onChange={(event) => update('phone', event.target.value)} /></label>
                </div>
                <label className="availability-toggle"><input type="checkbox" checked={Boolean(form.available)} onChange={(event) => update('available', event.target.checked)} /><span>Disponible para citas</span></label>
              </>
            )}

            {type === 'patient' && (
              <>
                <div className="form-grid">
                  <label className="form-field"><span>Nombre *</span><input required minLength="2" maxLength="100" value={form.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
                  <label className="form-field"><span>Teléfono *</span><input required pattern="(?=.*[0-9])[+0-9 ()-]{7,25}" maxLength="25" value={form.phone || ''} onChange={(event) => update('phone', event.target.value)} /></label>
                  <label className="form-field"><span>Correo *</span><input required type="email" maxLength="254" value={form.email || ''} onChange={(event) => update('email', event.target.value)} /></label>
                  <label className="form-field"><span>Fecha de nacimiento</span><input type="date" value={form.birth || ''} onChange={(event) => update('birth', event.target.value)} /></label>
                </div>
                <label className="form-field"><span>Notas</span><textarea rows="3" value={form.notes || ''} onChange={(event) => update('notes', event.target.value)} /></label>
              </>
            )}

            {error && <p className="form-error">{error}</p>}

            <div className="modal-footer">
              {record && type !== 'user' && (
                <button type="button" className="delete-record-button" onClick={() => onDelete(type, record.id)}><Icon name="trash" size={16} /> Eliminar</button>
              )}
              <span className="footer-spacer" />
              <button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button>
              <button type="submit" className="button button-primary">{record ? 'Guardar' : 'Crear'}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export default App
