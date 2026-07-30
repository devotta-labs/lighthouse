#!/usr/bin/env bash
# JDK 17, Maven and Tomcat for building and running DHIS2 from source.
#
# DHIS2 pins Java 17 as its minimum-java.version on every supported line, and
# the JDK ships the tools the agent needs for telemetry — jcmd, jstack, jmap,
# jfr, jdb. Tomcat 9 is only for 2.41, which packages a plain war instead of the
# executable Spring Boot war that 2.42+ produce; its base image is
# tomcat:9.0.111-jre17.
set -euo pipefail

MAVEN_VERSION=3.9.11
TOMCAT_VERSION=9.0.111
JAVA_DIR=/opt/java
MAVEN_DIR=/opt/maven
TOMCAT_DIR=/opt/tomcat

sudo mkdir -p "$JAVA_DIR" "$MAVEN_DIR" "$TOMCAT_DIR"

curl -fsSL \
  "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse" |
  sudo tar --extract --gzip --directory "$JAVA_DIR" --strip-components 1

curl -fsSL \
  "https://archive.apache.org/dist/maven/maven-3/${MAVEN_VERSION}/binaries/apache-maven-${MAVEN_VERSION}-bin.tar.gz" |
  sudo tar --extract --gzip --directory "$MAVEN_DIR" --strip-components 1

curl -fsSL \
  "https://archive.apache.org/dist/tomcat/tomcat-9/v${TOMCAT_VERSION}/bin/apache-tomcat-${TOMCAT_VERSION}.tar.gz" |
  sudo tar --extract --gzip --directory "$TOMCAT_DIR" --strip-components 1

# The tarballs unpack with owner-only permissions on some directories, and the
# agent runs as a non-root user.
sudo chmod -R a+rX "$JAVA_DIR" "$MAVEN_DIR" "$TOMCAT_DIR"

for binary in java javac jar jcmd jstack jmap jinfo jdb jfr keytool; do
  sudo ln -sfn "$JAVA_DIR/bin/$binary" "/usr/local/bin/$binary"
done
sudo ln -sfn "$MAVEN_DIR/bin/mvn" /usr/local/bin/mvn

java -version
JAVA_HOME="$JAVA_DIR" mvn --version
test -x "$TOMCAT_DIR/bin/catalina.sh"
