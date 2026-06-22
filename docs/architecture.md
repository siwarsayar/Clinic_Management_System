# Documentation technique

## Sujet

SOA Clinic est une plateforme backend de gestion clinique simplifiée. Elle permet de gérer des patients, des rendez-vous, des factures et des notifications.

## Architecture demandée

L'architecture suit exactement le modèle du cahier des charges:

1. Un client ou une interface de test appelle une API Gateway.
2. L'API Gateway expose REST et GraphQL.
3. L'API Gateway communique avec les microservices par gRPC.
4. Les microservices communiquent entre eux de manière asynchrone par Kafka.
5. Chaque microservice possède sa base de données indépendante.

## Flux de communication principal

```mermaid
sequenceDiagram
  participant C as Client
  participant G as API Gateway
  participant A as appointment-service
  participant K as Kafka
  participant B as billing-service
  participant N as notification-service

  C->>G: POST /api/appointments
  G->>A: gRPC CreateAppointment
  A->>A: INSERT SQLite
  A->>K: appointment.created
  A-->>G: Appointment
  G-->>C: JSON Appointment
  K-->>B: appointment.created
  B->>B: INSERT Invoice SQLite
  B->>K: invoice.created
  K-->>N: appointment.created
  K-->>N: invoice.created
  N->>N: INSERT Notifications SQLite
```

## Justification technique

- REST est utilisé pour les opérations simples: créer, consulter, modifier, supprimer.
- GraphQL est utilisé pour les requêtes flexibles, par exemple récupérer un patient avec ses rendez-vous, factures et notifications.
- gRPC est utilisé pour la communication synchrone interne entre gateway et microservices.
- Kafka est utilisé pour découpler la création de rendez-vous, la facturation automatique et les notifications.
- SQLite3 respecte la contrainte de bases SQL autorisées.

## Scénario de démonstration

1. Créer un patient depuis REST ou GraphQL.
2. Créer un rendez-vous pour ce patient.
3. Vérifier que la facture est générée automatiquement.
4. Vérifier que deux notifications sont créées:
   - une notification de rendez-vous;
   - une notification de facture.
5. Lire les données via GraphQL avec une seule requête.
