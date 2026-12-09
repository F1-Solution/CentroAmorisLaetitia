# syntax=docker/dockerfile:1.7
# Server di prova SOLO per le prove dell'account agente (1F-W5, DR-456): sshd vero, sudo vero, utente `agente`.
# Base già presente per digest; chiavi, programmi finti e cartelle nascono nella prova, non qui.
#   docker build -t amoris-agente-prova:<tag> - < infra/deploy/tests/agente-prova.Dockerfile
FROM ubuntu:22.04@sha256:5ec03bb3441e8b0bf3b4f9cd4629a1ae763010dc3035bb8da3ae6cf026486401
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends openssh-server openssh-client sudo openssl \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -M -d /nonexistent -s /bin/sh agente \
 && usermod -p '*' agente \
 && mkdir -p /run/sshd /opt/amoris/agente /etc/ssh/authorized_keys /etc/systemd/system /srv/finto \
 && chmod 777 /srv/finto \
 && printf '%s\n' \
    'Port 22' \
    'HostKey /etc/ssh/ssh_host_ed25519_key' \
    'PasswordAuthentication no' \
    'KbdInteractiveAuthentication no' \
    'PermitRootLogin no' \
    'UsePAM no' \
    'AllowUsers agente' \
    '' \
    'Match User agente' \
    '    AuthorizedKeysFile /etc/ssh/authorized_keys/%u' \
    '    ForceCommand /opt/amoris/agente/amoris-agente' \
    '    AllowTcpForwarding no' \
    '    X11Forwarding no' \
    '    PermitTTY no' \
    > /etc/ssh/sshd_config
CMD ["sleep", "3600"]
