/* Identify catalog objects using the saved WCS of one image in the target group. */
var WN_SIMBAD = "https://simbad.cfa.harvard.edu/simbad/sim-tap/sync";

function wnSkyPoint( point )
{
   return point && typeof point.x == "number" && isFinite( point.x )
      && typeof point.y == "number" && isFinite( point.y ) && Math.abs( point.y ) <= 90;
}

function wnSkyDistance( ra1, dec1, ra2, dec2 )
{
   var radians = Math.PI/180;
   var dRa = Math.sin( (ra2 - ra1)*radians/2 );
   var dDec = Math.sin( (dec2 - dec1)*radians/2 );
   var a = dDec*dDec + Math.cos( dec1*radians )*Math.cos( dec2*radians )*dRa*dRa;
   return 2*Math.asin( Math.sqrt( Math.min( 1, Math.max( 0, a ) ) ) )/radians;
}

function wnObjectKeyword( window )
{
   var keywords = window.keywords || [];
   for ( var i = 0; i < keywords.length; ++i )
      if ( keywords[i].name.toUpperCase() == "OBJECT" )
         return String( keywords[i].value ).trim().replace( /^'|'$/g, "" ).trim();
   return "";
}

function wnReadField( window, file )
{
   if ( !window.hasAstrometricSolution ) return null;
   var view = window.mainView, x = view.image.width/2, y = view.image.height/2;
   var center = window.imageToCelestial( x, y );
   if ( !wnSkyPoint( center ) ) return null;
   var corners = [
      window.imageToCelestial( 0.5, 0.5 ), window.imageToCelestial( 2*x-0.5, 0.5 ),
      window.imageToCelestial( 0.5, 2*y-0.5 ), window.imageToCelestial( 2*x-0.5, 2*y-0.5 )
   ];
   var radius = 0, ra = (center.x % 360 + 360) % 360;
   for ( var i = 0; i < corners.length; ++i )
      if ( wnSkyPoint( corners[i] ) )
         radius = Math.max( radius, wnSkyDistance( ra, center.y, corners[i].x, corners[i].y ) );
   if ( radius <= 0 ) return null;

   var channels = file.channels || wnExtractChannels( file.name );
   return { ra:ra, dec:center.y, radius:radius, file:file.name, objectName:wnObjectKeyword( window ),
            channels:channels.length ? channels : view.image.isColor ? ["OSC"] : [] };
}

function wnFindField( files )
{
   var field, i;
   for ( i = 0; i < files.length; ++i )
      if ( files[i].window )
      {
         try { field = wnReadField( files[i].window, files[i] ); if ( field ) return field; }
         catch ( e ) { console.warningln( "Workflow Navigator could not read an open stack's WCS: " + e ); }
      }
   for ( i = 0; i < files.length; ++i )
   {
      var file = files[i];
      if ( file.window || !file.path ) continue;
      var opened = [];
      try
      {
         opened = ImageWindow.open( file.path, "", "", true );
         for ( var j = 0; j < opened.length; ++j )
         {
            field = wnReadField( opened[j], file );
            if ( field ) return field;
         }
      }
      catch ( e ) { console.warningln( "Workflow Navigator could not read a stack's WCS: " + e ); }
      finally
      {
         for ( var k = 0; k < opened.length; ++k ) opened[k].forceClose();
      }
   }
   return null;
}

function wnCatalogNames( names )
{
   var result = [];
   for ( var i = 0; i < names.length; ++i )
   {
      var name = String( names[i] || "" ).trim().replace( /\s+/g, " " );
      if ( !name || name.length > 80 || /^untitled target$/i.test( name ) ) continue;
      var catalog = /^(M|NGC|IC|LDN|LBN|VDB|B|SH\s*2|ABELL|UGC|PGC) ?-? ?(\d+[a-z]?)$/i.exec( name );
      if ( catalog )
      {
         var prefix = catalog[1].toUpperCase().replace( /\s/g, "" );
         name = (prefix == "SH2" ? "Sh 2-" : prefix + " ") + catalog[2];
      }
      else if ( !/^NAME /i.test( name ) )
         result.push( "NAME " + name );
      if ( result.indexOf( name ) < 0 ) result.push( name );
   }
   return result;
}

function wnCatalogQuery( field, names )
{
   var columns = "b.main_id,b.otype,b.ra,b.dec,b.galdim_majaxis,b.nbref AS refs,t.path,t.description";
   var typeJoin = " LEFT JOIN otypedef AS t ON b.otype=t.otype";
   if ( names.length )
   {
      var identifiers = names.map( function( name ){ return "'" + name.replace( /'/g, "''" ) + "'"; } );
      return "SELECT TOP 25 " + columns + ",i.id AS match_id FROM ident AS i"
         + " JOIN basic AS b ON b.oid=i.oidref" + typeJoin
         + " WHERE i.id IN (" + identifiers.join( "," ) + ")";
   }
   var ra = field.ra.toFixed( 7 ), dec = field.dec.toFixed( 7 );
   var radius = Math.min( 12, field.radius*1.1 ).toFixed( 7 );
   var core = Math.min( 0.15, field.radius*0.2 ).toFixed( 7 );
   function cone( size )
   {
      return "1=CONTAINS(POINT('ICRS',b.ra,b.dec),CIRCLE('ICRS'," + ra + "," + dec + "," + size + "))";
   }
   return "SELECT TOP 200 " + columns + ",b.main_id AS match_id FROM basic AS b" + typeJoin
      + " WHERE " + cone( radius )
      + " AND (t.path='G' OR t.path LIKE 'G > %' OR t.path LIKE 'ISM%' OR t.path LIKE 'Cl*%'"
      + " OR b.otype IN ('PN','PN?') OR " + cone( core ) + ") ORDER BY refs DESC";
}

function wnParseCatalog( data, hasNames )
{
   var rows = data.replace( /^\uFEFF/, "" ).split( /\r?\n/ );
   if ( rows.shift().trim().toLowerCase() != "main_id\totype\tra\tdec\tgaldim_majaxis\trefs\tpath\tdescription\tmatch_id" )
      throw new Error( "Unexpected SIMBAD response" );
   function unquote( value ) { return value.trim().replace( /^"|"$/g, "" ).replace( /""/g, '"' ); }
   var objects = [];
   for ( var i = 0; i < rows.length; ++i )
   {
      var cols = rows[i].split( "\t" ).map( unquote );
      if ( cols.length != 9 || !cols[2] || !cols[3] ) continue;
      var ra = Number( cols[2] ), dec = Number( cols[3] );
      if ( !isFinite( ra ) || !isFinite( dec ) || Math.abs( dec ) > 90 ) continue;
      objects.push( { name:cols[0].replace( /\s+/g, " " ), type:cols[1], ra:ra, dec:dec,
         diameter:Number( cols[4] ) || 0, refs:Number( cols[5] ) || 0,
         path:cols[6], description:cols[7], named:hasNames && !!cols[8] } );
   }
   return objects;
}

function wnCatalogKind( object )
{
   var path = object.path.split( /\s*>\s*/ );
   if ( path.indexOf( "SNR" ) >= 0 || object.type == "SNR" ) return "SNR";
   if ( /^(RNe|DNe|MoC|Cld|Glb)$/i.test( object.type ) ) return "Dust";
   if ( path[0] == "G" ) return "Galaxy";
   if ( path[0] == "Cl*" ) return "Star cluster";
   if ( path.indexOf( "PN" ) >= 0 ) return "Planetary nebula";
   if ( path.indexOf( "HII" ) >= 0 || path.indexOf( "SFR" ) >= 0 || path.indexOf( "GNe" ) >= 0 )
      return "Emission";
   if ( path[0] == "*" ) return "Star";
   return "Other";
}

function wnRankCatalog( objects, field )
{
   var ranked = [], seen = Object.create( null );
   objects.sort( function( a, b ){ return Number( b.named ) - Number( a.named ); } );
   for ( var i = 0; i < objects.length; ++i )
   {
      var object = objects[i];
      if ( seen[object.name] ) continue;
      seen[object.name] = true;
      var distance = wnSkyDistance( field.ra, field.dec, object.ra, object.dec );
      var scale = Math.min( 12, field.radius ), extent = Math.min( 4, object.diameter/120 );
      var kind = wnCatalogKind( object ), pointSource = kind == "Star" || kind == "Other";
      // A name match still has to agree with the solved field. Unnamed stars
      // have to be very close to center to compete with extended objects.
      if ( distance > scale + extent || !object.named && pointSource && distance > Math.min( 0.05, scale*0.15 ) )
         continue;
      object.kind = kind;
      object.score = (object.named ? 6 : 0) + Math.log( 1 + object.refs )*0.19
         + Math.min( 1, extent/scale )*1.5 - 2.7*distance/Math.max( scale + extent, 0.001 )
         - (pointSource && !object.named ? 1.25 : 0);
      ranked.push( object );
   }
   ranked.sort( function( a, b ){ return b.score - a.score; } );
   return ranked;
}

function wnQueryCatalog( field, names, deadline )
{
   var transfer = new NetworkTransfer, data = new ByteArray;
   transfer.setURL( WN_SIMBAD + "?request=doQuery&lang=adql&format=tsv&query="
                    + encodeURIComponent( wnCatalogQuery( field, names ) ) );
   transfer.setConnectionTimeout( 5 );
   transfer.onTransferProgress = function(){ return Date.now() < deadline; };
   transfer.onDownloadDataAvailable = function( chunk )
   {
      data.add( chunk );
      return data.length < 500000;
   };
   try
   {
      if ( !transfer.download() || transfer.responseCode != 200 )
         throw new Error( "SIMBAD request failed (HTTP " + transfer.responseCode + ")" );
      return wnRankCatalog( wnParseCatalog( data.utf8ToString(), names.length > 0 ), field );
   }
   finally { transfer.closeConnection(); }
}

function wnLookupField( field, target )
{
   var names = wnCatalogNames( [field.objectName, target] );
   var deadline = Date.now() + 12000, ranked = [];
   if ( names.length )
      ranked = wnQueryCatalog( field, names, deadline );
   if ( !ranked.length )
      ranked = wnQueryCatalog( field, [], deadline );
   if ( ranked.length && !ranked[0].named && ranked[0].score < 0.3 )
      return { match:null, ambiguous:false };
   return { match:ranked[0] || null, ambiguous:ranked.length > 1 && ranked[0].score - ranked[1].score < 0.35 };
}
