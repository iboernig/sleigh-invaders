# Sleigh Invaders in a container — Red Hat Hardened Images Apache (httpd).
#
# Base image: "httpd" from the Red Hat Hardened Images catalog
#   https://images.redhat.com/?name=httpd
# Project Hummingbird — CIS-hardened, signed, SBOM attached. Runs httpd
# as the non-root 'apache' user on unprivileged port 8080; the config is
# RHEL-style (/etc/httpd/conf/httpd.conf, DocumentRoot /var/www/html).
# The '2.4' tag tracks the hardened stream and picks up rebuilds.
#
# NOTE: the hardened 'default' variant has NO shell and NO package
# manager — RUN steps and shell-based HEALTHCHECKs will fail. If a build
# step is ever needed, switch the FROM to the '-builder' variant tag
# (ships dnf + bash), do the work there, and copy the result over.
#
# Build and run:
#   podman build -t sleigh-invaders .
#   podman run --rm -p 8080:8080 localhost/sleigh-invaders
#   → http://localhost:8080

FROM registry.access.redhat.com/hi/httpd:2.4

# Release knob — bump (or override with --build-arg) on releases.
# NB: buildah may serve a cached LABEL layer across --build-arg
# overrides; pass --no-cache when bumping the version without other
# Containerfile changes.
ARG GAME_VERSION=1.0.0

LABEL org.opencontainers.image.title="sleigh-invaders" \
      org.opencontainers.image.description="Festive Space Invaders-style arcade game: Santa's Lightwell sleigh defends the presents and patches CVEs" \
      org.opencontainers.image.version="${GAME_VERSION}" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.source="https://github.com/iboernig/sleigh-invaders" \
      org.opencontainers.image.base.name="registry.access.redhat.com/hi/httpd:2.4"

# The game is pure static content — no build step, just the docroot.
# Files stay root-owned and world-readable: httpd only needs read access,
# and the serving user cannot modify the content it serves.
# USER is inherited from the base image (non-root 'apache').
COPY index.html style.css /var/www/html/
COPY js/ /var/www/html/js/

EXPOSE 8080
