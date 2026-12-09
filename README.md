# Clinic Management System – Microservices Architecture



Projet backend en JavaScript/Node.js respectant le cahier des charges Microservices: API Gateway, REST, GraphQL, gRPC, Kafka 4 et bases de donnees separees.

## Architecture claire du projet

L'application suit une architecture microservices. Le client ne communique jamais directement avec les microservices. Toutes les requetes passent d'abord par l'API Gateway. La Gateway expose deux interfaces pour le client: REST pour les operations classiques et GraphQL pour les requetes flexibles. Ensuite, la Gateway appelle les microservices avec gRPC. Les microservices restent independants et possedent chacun leur propre base SQLite. Kafka 4 est utilise uniquement pour la communication asynchrone entre microservices.

```mermaid
flowchart LR
  Client[Client / Postman / Interface statique] --> Gateway[API Gateway Express]

  Gateway --> REST[REST API /api]
  Gateway --> GraphQL[GraphQL /graphql]

  Gateway -- gRPC --> PatientService[patient-service]
  Gateway -- gRPC --> AppointmentService[appointment-service]
  Gateway -- gRPC --> BillingService[billing-service]
  Gateway -- gRPC --> NotificationService[notification-service]

  PatientService --> PatientDB[(patients.sqlite)]
  AppointmentService --> AppointmentDB[(appointments.sqlite)]
  BillingService --> BillingDB[(billing.sqlite)]
  NotificationService --> NotificationDB[(notifications.sqlite)]

  AppointmentService -- produit appointment.created --> Kafka[(Kafka 4)]
  Kafka -- consomme appointment.created --> BillingService
  Kafka -- consomme appointment.created --> NotificationService
  BillingService -- produit invoice.created --> Kafka
  Kafka -- consomme invoice.created --> NotificationService
```

## Sens des communications

| Communication | Technologie | Description |
| --- | --- | --- |
| Client vers API Gateway | HTTP REST / GraphQL | Le client teste l'application depuis Postman, navigateur ou interface statique |
| API Gateway vers microservices | gRPC | La Gateway appelle les services internes avec les fichiers `.proto` |
| Microservice vers sa base | SQLite3 | Chaque microservice possede sa propre base de donnees |
| Microservice vers microservice | Kafka 4 | Communication asynchrone par evenements metier |

## Composants et ports

| Composant | Port | Role |
| --- | --- | --- |
| API Gateway | `3000` | Point d'entree principal REST + GraphQL |
| patient-service | `50051` | Gestion des patients |
| appointment-service | `50052` | Gestion des rendez-vous |
| billing-service | `50053` | Gestion des factures |
| notification-service | `50054` | Gestion des notifications |
| Kafka 4 | `9092` | Broker d'evenements |

## Role des microservices

| Microservice | Responsabilite | Base de donnees | Communication |
| --- | --- | --- | --- |
| `patient-service` | Creer, modifier, consulter et supprimer les patients | `data/patients.sqlite` | gRPC |
| `appointment-service` | Gerer les rendez-vous medicaux | `data/appointments.sqlite` | gRPC + Kafka producteur |
| `billing-service` | Gerer les factures | `data/billing.sqlite` | gRPC + Kafka consommateur/producteur |
| `notification-service` | Gerer les notifications | `data/notifications.sqlite` | gRPC + Kafka consommateur |

La logique metier reste dans les microservices. L'API Gateway sert seulement de point d'entree et de routeur vers les services internes.

## Scenario metier principal

Quand un rendez-vous est cree:

1. Le client envoie `POST /api/appointments` a l'API Gateway.
2. L'API Gateway appelle `appointment-service` avec gRPC.
3. `appointment-service` enregistre le rendez-vous dans `appointments.sqlite`.
4. `appointment-service` publie l'evenement Kafka `appointment.created`.
5. `billing-service` consomme `appointment.created` et cree une facture.
6. `billing-service` publie l'evenement Kafka `invoice.created`.
7. `notification-service` consomme `appointment.created` et `invoice.created`.
8. `notification-service` cree les notifications dans `notifications.sqlite`.

```mermaid
sequenceDiagram
  participant C as Client
  participant G as API Gateway
  participant A as appointment-service
  participant K as Kafka 4
  participant B as billing-service
  participant N as notification-service

  C->>G: POST /api/appointments
  G->>A: gRPC CreateAppointment
  A->>A: INSERT appointments.sqlite
  A->>K: appointment.created
  A-->>G: Appointment
  G-->>C: JSON Appointment
  K-->>B: appointment.created
  B->>B: INSERT billing.sqlite
  B->>K: invoice.created
  K-->>N: appointment.created
  K-->>N: invoice.created
  N->>N: INSERT notifications.sqlite
```

## Installation

```bash
npm install
```

## Execution avec Docker Compose

```bash
docker compose up --build
```

La Gateway est disponible sur:

- Interface statique: <http://localhost:3000>
- REST: <http://localhost:3000/api>
- GraphQL: <http://localhost:3000/graphql>

## Execution locale sans Docker

Il faut un Kafka accessible sur `localhost:9092`.

```bash
npm run start:all
```

## Contrats gRPC

Les fichiers Protobuf sont dans [protos](./protos):

- `patient.proto`: CRUD patients.
- `appointment.proto`: CRUD rendez-vous et changement de statut.
- `billing.proto`: factures et paiement.
- `notification.proto`: notifications et lecture.

## Endpoints REST

| Methode | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Etat de la Gateway |
| POST | `/api/patients` | Creer un patient |
| GET | `/api/patients` | Lister les patients |
| GET | `/api/patients/:id` | Consulter un patient |
| PUT | `/api/patients/:id` | Modifier un patient |
| DELETE | `/api/patients/:id` | Supprimer un patient |
| POST | `/api/appointments` | Creer un rendez-vous |
| GET | `/api/appointments?patient_id=1` | Lister les rendez-vous |
| GET | `/api/appointments/:id` | Consulter un rendez-vous |
| PATCH | `/api/appointments/:id/status` | Changer le statut |
| DELETE | `/api/appointments/:id` | Supprimer un rendez-vous |
| POST | `/api/invoices` | Creer une facture manuellement |
| GET | `/api/invoices?patient_id=1` | Lister les factures |
| GET | `/api/invoices/:id` | Consulter une facture |
| PATCH | `/api/invoices/:id/pay` | Marquer une facture payee |
| POST | `/api/notifications` | Creer une notification manuellement |
| GET | `/api/notifications?patient_id=1` | Lister les notifications |
| PATCH | `/api/notifications/:id/read` | Marquer une notification lue |

## Exemples REST

Creer un patient:

```bash
curl -X POST http://localhost:3000/api/patients \
  -H "Content-Type: application/json" \
  -d "{\"full_name\":\"Siwar Ben Ali\",\"email\":\"siwar@example.com\",\"phone\":\"22111222\"}"
```

Creer un rendez-vous:

```bash
curl -X POST http://localhost:3000/api/appointments \
  -H "Content-Type: application/json" \
  -d "{\"patient_id\":1,\"doctor_name\":\"Dr Gontara\",\"specialty\":\"cardiologie\",\"scheduled_at\":\"2026-06-20T09:00:00Z\"}"
```

## Schema GraphQL

Types principaux:

- `Patient`
- `Appointment`
- `Invoice`
- `Notification`

Requete flexible:

```graphql
query {
  patients {
    id
    full_name
    appointments {
      id
      status
      scheduled_at
    }
    invoices {
      id
      amount
      status
    }
    notifications {
      id
      type
      message
      read
    }
  }
}
```

## Topics Kafka

| Topic | Producteur | Consommateurs | Message |
| --- | --- | --- | --- |
| `appointment.created` | `appointment-service` | `billing-service`, `notification-service` | `appointment_id`, `patient_id`, `doctor_name`, `specialty`, `scheduled_at` |
| `invoice.created` | `billing-service` | `notification-service` | `invoice_id`, `appointment_id`, `patient_id`, `amount`, `status` |

## Bases de donnees

Chaque microservice possede sa propre base SQLite3:

| Service | Base |
| --- | --- |
| `patient-service` | `data/patients.sqlite` |
| `appointment-service` | `data/appointments.sqlite` |
| `billing-service` | `data/billing.sqlite` |
| `notification-service` | `data/notifications.sqlite` |

## Tests Postman

Les fichiers Postman sont dans [postman](./postman):

- `SOA-Clinic-REST.postman_collection.json`: collection REST importable.
- `SOA-Clinic-gRPC-test-cases.json`: inputs et outputs attendus pour tester gRPC.

## Structure du projet

```text
api-gateway/
  public/
  src/
services/
  patient-service/
  appointment-service/
  billing-service/
  notification-service/
protos/
src/common/
postman/
docker-compose.yml
```

## Points importants pour la soutenance

- REST et GraphQL sont exposes uniquement par l'API Gateway.
- Les microservices exposent une interface gRPC.
- Kafka 4 est utilise pour des evenements metier pertinents.
- Chaque microservice possede sa propre base SQLite3.
- Les contrats `.proto` sont separes de l'implementation.
