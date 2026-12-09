CREATE TABLE IF NOT EXISTS "connections" (
	"store_tenant_id" uuid NOT NULL,
	"courier_tenant_id" uuid NOT NULL,
	"shipper_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connections_store_tenant_id_courier_tenant_id_pk" PRIMARY KEY("store_tenant_id","courier_tenant_id")
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "linked_tenant_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "linked_order_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "carrier_tenant_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "quoted_price" integer;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "listed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "contact_phone" text;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "connections" ADD CONSTRAINT "connections_store_tenant_id_tenants_id_fk" FOREIGN KEY ("store_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "connections" ADD CONSTRAINT "connections_courier_tenant_id_tenants_id_fk" FOREIGN KEY ("courier_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
