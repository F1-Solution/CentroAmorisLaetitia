#!/bin/sh
# Helper di SSH_ASKPASS per `amoris-agente chiave installa` (HO-059 §6, DR-456): stampa la password ricevuta
# nell'ambiente del processo, mai in argomenti o file. Copia di root in /opt/amoris/agente/amoris-askpass (0755).
printf '%s\n' "${AMORIS_SUB_PW-}"
