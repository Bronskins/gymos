/**
 * Spanish text for the business-rule errors our SQL functions raise (SQLSTATE P0001).
 * The database keeps English messages (they are also what the DB tests assert on);
 * the app translates them here before showing them. Unknown messages pass through.
 */
const DB_MESSAGES: Record<string, string> = {
  "A completed workout cannot be reopened": "Un entrenamiento terminado no se puede reabrir.",
  "A workout can have at most 60 exercises": "Una rutina puede tener como máximo 60 ejercicios.",
  "Add at least one exercise": "Agregá al menos un ejercicio.",
  "Adjustment must be a non-zero amount up to 100,000": "El ajuste debe ser distinto de cero y de hasta 100.000.",
  "Adjustment would make the balance negative": "El ajuste dejaría el saldo en negativo.",
  "Challenge completion is tracked automatically": "La finalización del desafío se registra automáticamente.",
  "Challenge not found": "No se encontró el desafío.",
  "Exercise not found in this gym": "No se encontró el ejercicio en este gimnasio.",
  "Gym URL may only contain lowercase letters, numbers and dashes (3-48 characters)":
    "La URL del gimnasio solo puede tener minúsculas, números y guiones (de 3 a 48 caracteres).",
  "Gym name is too short": "El nombre del gimnasio es demasiado corto.",
  "Gym not found": "No se encontró el gimnasio.",
  "Gym ownership can only be changed by GymOS support": "Solo el soporte de GymOS puede cambiar el dueño de un gimnasio.",
  "Invalid check-in code": "El código de ingreso no es válido.",
  "Invalid status change": "Ese cambio de estado no es válido.",
  "Manual check-ins must be within the last 7 days": "Los ingresos manuales tienen que ser de los últimos 7 días.",
  "Member not found in this gym": "No se encontró al socio en este gimnasio.",
  "Membership owner and gym cannot be changed": "No se puede cambiar el titular ni el gimnasio de una membresía.",
  "Not a member of this gym": "No sos miembro de este gimnasio.",
  "Not authenticated": "Tenés que iniciar sesión.",
  "Only GymOS administrators can change a gym's status": "Solo los administradores de GymOS pueden cambiar el estado de un gimnasio.",
  "Only label, limits, expiry and revocation can be changed on an invite":
    "En una invitación solo se puede cambiar la etiqueta, los límites, el vencimiento y la revocación.",
  "Only progress can be updated": "Solo se puede actualizar el progreso.",
  "Only the gym owner can change roles or permissions": "Solo el dueño del gimnasio puede cambiar roles o permisos.",
  "Only the gym owner can manage administrators": "Solo el dueño del gimnasio puede administrar a los administradores.",
  "Platform administrator access required": "Se requiere acceso de administrador de la plataforma.",
  "Please provide a reason for the adjustment": "Indicá el motivo del ajuste.",
  "Progress for this challenge is tracked automatically": "El progreso de este desafío se registra automáticamente.",
  "Redemption not found": "No se encontró el canje.",
  "Staff access required": "Se requiere acceso de staff.",
  "That gym URL is already taken": "Esa URL de gimnasio ya está en uso.",
  "That workout is not assigned to you": "Esa rutina no está asignada a vos.",
  "The goal type can't change after members have joined": "El tipo de objetivo no se puede cambiar una vez que se sumaron socios.",
  "The gym URL cannot be changed": "La URL del gimnasio no se puede cambiar.",
  "The selected person is not a member of this gym": "La persona elegida no es socia de este gimnasio.",
  "The selected trainer is not active staff in this gym": "El entrenador elegido no es staff activo de este gimnasio.",
  "This check-in code has expired. Scan the code at reception again.":
    "Este código de ingreso venció. Escaneá de nuevo el código en recepción.",
  "This gym already has an owner": "Este gimnasio ya tiene dueño.",
  "This gym has reached its member limit": "Este gimnasio alcanzó su límite de socios.",
  "This gym has reached its trainer limit": "Este gimnasio alcanzó su límite de entrenadores.",
  "This gym is not accepting new members right now": "Este gimnasio no está aceptando socios nuevos en este momento.",
  "This invite code is invalid or has expired": "Este código de invitación no es válido o ya venció.",
  "This reward has redemptions. Archive it instead of deleting it.": "Este premio ya tiene canjes. Archivalo en lugar de borrarlo.",
  "This reward is not available": "Este premio no está disponible.",
  "This reward is out of stock": "Este premio no tiene stock.",
  "Unknown subscription plan": "Plan de suscripción desconocido.",
  "Unknown timezone": "Zona horaria desconocida.",
  "Workout not found, or you are not allowed to edit it": "No se encontró la rutina o no tenés permiso para editarla.",
  "Workout owner cannot be changed": "No se puede cambiar el dueño del entrenamiento.",
  "Workout start time cannot be in the future": "El inicio del entrenamiento no puede estar en el futuro.",
  "You are not an active member of this gym": "No sos socio activo de este gimnasio.",
  "You cannot change your own membership": "No podés cambiar tu propia membresía.",
  "You do not have access to analytics": "No tenés acceso a las estadísticas.",
  "You do not have enough points for this reward": "No tenés puntos suficientes para este premio.",
  "You do not have permission to adjust points": "No tenés permiso para ajustar puntos.",
  "You do not have permission to manage members": "No tenés permiso para administrar socios.",
  "You do not have permission to manage trainers": "No tenés permiso para administrar entrenadores.",
  "You have reached the maximum number of gyms for one account": "Alcanzaste la cantidad máxima de gimnasios por cuenta.",
  "Your membership at this gym is not active. Please contact the gym.":
    "Tu membresía en este gimnasio no está activa. Comunicate con el gimnasio.",
};

export function translateDbMessage(message: string): string {
  return DB_MESSAGES[message.trim()] ?? message;
}
