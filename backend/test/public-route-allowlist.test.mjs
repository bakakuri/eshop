import test from 'node:test';
import assert from 'node:assert/strict';
import {publicRouteAllowed} from '../cloud/public-route-allowlist.mjs';
test('public access only allows browsing and customer account flows',()=>{
 for(const route of ['/data.json','/api/v1/categories','/api/v1/auth/me','/api/v1/account/orders','/api/v1/account/commerce'])assert.ok(publicRouteAllowed(route,'GET'),route);
 for(const route of ['/api/v1/auth/register','/api/v1/auth/login','/api/v1/auth/logout','/api/v1/account/commerce'])assert.ok(publicRouteAllowed(route,'POST'),route);
 for(const route of ['/api/v1/account/orders','/api/v1/account/orders/quote','/api/v1/account/logistics','/api/v1/admin','/api/v1/seller','/api/v1/account/finance'])assert.equal(publicRouteAllowed(route,'POST'),false,route);
 assert.equal(publicRouteAllowed('/api/v1/admin','GET'),false);
});
