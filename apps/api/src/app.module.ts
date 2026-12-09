import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller';
import { BillingController } from './billing/billing.controller';
import { AuthGuard } from './common/auth';
import { DbModule } from './db/db.module';
import { DriversController } from './drivers/drivers.controller';
import { DteController } from './dte/dte.controller';
import { DteService } from './dte/dte.service';
import { IntegrationsController } from './integrations/integrations.controller';
import { MarketplaceController } from './marketplace/marketplace.controller';
import { NotificationsController, NotificationsService } from './notifications/notifications';
import { GeocodingService } from './geo/geocoder';
import { InventoryController, InventoryService } from './inventory/inventory';
import { MercadoLibreController } from './integrations/mercadolibre';
import { MercadoLibreService } from './integrations/mercadolibre.service';
import { PhotosController } from './orders/photos';
import { MailService } from './notifications/mail';
import { OrdersController, TrackingController } from './orders/orders.controller';
import { OrdersService } from './orders/orders.service';
import { RoutingController } from './routing/routing.controller';
import { TenantsController } from './tenants/tenants.controller';

@Module({
  imports: [
    DbModule,
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET ?? (process.env.NODE_ENV === 'production' ? undefined : 'dev-secret'),
      signOptions: { expiresIn: '12h' },
    }),
  ],
  controllers: [
    AuthController, TenantsController, OrdersController, TrackingController, DriversController,
    RoutingController, BillingController, DteController, IntegrationsController, MarketplaceController, NotificationsController, InventoryController, MercadoLibreController, PhotosController,
  ],
  providers: [OrdersService, DteService, NotificationsService, GeocodingService, InventoryService, MercadoLibreService, MailService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
