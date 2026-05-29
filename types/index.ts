export type User = {
  id: string
  email: string
  fullName: string
  role: 'admin' | 'doctor' | 'staff'
  createdAt: string
}

export type Patient = {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  address: string
  notes: string
  createdAt: string
}

export type Appointment = {
  id: string
  patientId: string
  doctorId: string
  appointmentDate: string
  status: 'scheduled' | 'completed' | 'cancelled'
  notes: string
  createdAt: string
}

export type MedicalRecord = {
  id: string
  patientId: string
  recordType: string
  content: string
  createdAt: string
}
