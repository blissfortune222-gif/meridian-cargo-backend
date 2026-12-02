export const packageTypeDefs = `
  # =====================================================
  # ENUMS
  # =====================================================

  enum ShipmentMethod {
    AIR
    SEA
  }

  enum ShipmentStatus {
    Pending
    Confirmed
    Processing
    In_Transit
    Arrived
    Delivered
    Cancelled
  }

  enum RouteStatus {
    MOVING
    STOPPED
  }

  # =====================================================
  # SHIPMENT SUMMARY
  # =====================================================

  type ShipmentSummary {
    total: Int!
    active: Int!
    delivered: Int!
    pending: Int!
    air: Int!
    sea: Int!
  }

  # =====================================================
  # PACKAGE DIMENSIONS
  # =====================================================

  type Dimensions {
    length: Float!
    width: Float!
    height: Float!
    unit: String!
  }

  # =====================================================
  # PACKAGE EVENTS
  # =====================================================

  type PackageEvent {
    date: String!
    location: String!
    description: String!
    status: ShipmentStatus!
  }

  # =====================================================
  # PACKAGE
  # =====================================================

  type Package {
    id: ID!
    trackingNumber: String!
    customerId: ID!

    senderName: String!
    senderEmail: String!
    senderPhone: String!

    receiverName: String!
    receiverEmail: String!
    receiverPhone: String!

    origin: String!
    destination: String!
    method: ShipmentMethod!

    description: String
    weight: Float!
    dimensions: Dimensions!
    specialInstructions: String

    status: ShipmentStatus!

    estimatedCost: Float
    estimatedDelivery: String

    # Shipment hold information
    holdLocation: String
    holdReason: String
    paymentRequired: Boolean

    # Route information
    routeProgress: Float
    routeStatus: RouteStatus

    stopLocation: String
    stopLatitude: Float
    stopLongitude: Float

    routeDurationMs: Float
    routeStartedAt: String
    routeUpdatedAt: String

    events: [PackageEvent!]!

    createdAt: String!
    updatedAt: String!
  }

  # =====================================================
  # PAGINATION
  # =====================================================

  type PackagePage {
    items: [Package!]!
    total: Int!
    page: Int!
    limit: Int!
  }

  # =====================================================
  # INPUT TYPES
  # =====================================================

  input DimensionsInput {
    length: Float!
    width: Float!
    height: Float!
    unit: String!
  }

  input CreatePackageInput {
    customerId: ID

    senderName: String!
    senderEmail: String!
    senderPhone: String!

    receiverName: String!
    receiverEmail: String!
    receiverPhone: String!

    origin: String!
    destination: String!

    method: ShipmentMethod!

    description: String
    weight: Float!
    dimensions: DimensionsInput!
    specialInstructions: String

    estimatedCost: Float
    estimatedDelivery: String
  }

  input UpdatePackageInput {
    senderName: String
    senderEmail: String
    senderPhone: String

    receiverName: String
    receiverEmail: String
    receiverPhone: String

    origin: String
    destination: String

    method: ShipmentMethod

    description: String
    weight: Float

    dimensions: DimensionsInput

    specialInstructions: String

    # Admin-editable shipping information
    estimatedCost: Float
    estimatedDelivery: String
  }

  input UpdatePackageStatusInput {
    status: ShipmentStatus!
    location: String!
    description: String!
  }

  # =====================================================
  # ROUTE CHECKPOINT
  # =====================================================

  input StopPackageRouteInput {
    location: String!
    latitude: Float!
    longitude: Float!
    progress: Float!
  }

  # =====================================================
  # QUERIES
  # =====================================================

  extend type Query {
    packages(
      page: Int = 1
      limit: Int = 20
      status: ShipmentStatus
      method: ShipmentMethod
      search: String
    ): PackagePage!

    package(id: ID!): Package

    trackPackage(trackingNumber: String!): Package

    shipmentSummary: ShipmentSummary!
  }

  # =====================================================
  # MUTATIONS
  # =====================================================

  extend type Mutation {
    createPackage(input: CreatePackageInput!): Package!

    updatePackage(
      id: ID!
      input: UpdatePackageInput!
    ): Package!

    updatePackageStatus(
      id: ID!
      input: UpdatePackageStatusInput!
    ): Package!

    cancelPackage(id: ID!): Package!

    deletePackage(id: ID!): Boolean!

    # Stop shipment at a selected checkpoint
    stopPackageRoute(
      id: ID!
      input: StopPackageRouteInput!
    ): Package!

    # Resume shipment movement
    resumePackageRoute(id: ID!): Package!
  }
`;
