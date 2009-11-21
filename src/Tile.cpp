// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Tile.cpp
//  Description : Tile
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "Tile.h"
#include <Box2D.h>

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
Tile::Tile():
_string_id()
{
	_id = -1;
}

/************************************************************************/
/* Load from XML                                                        */
/************************************************************************/
void Tile::load_from_xml_node(CL_DomElement & element, Screen & screen, CL_VirtualDirectory & vd)
{
	// SPRITE
	unsigned int t1 = CL_System::get_time();
	_sprite = CL_Sprite(screen.get_gc(), element.get_attribute("image"), vd);
	unsigned int t2 = CL_System::get_time();
	int ttttttttttt= t2 - t1;
	
	// ID
	CL_String string_id = element.get_attribute("id");
	string_id = string_id.substr(string_id.find_first_of("_")+1, string_id.size());
	_id = CL_StringHelp::text_to_int(string_id);	
	_string_id = string_id;

	// COLLISIONS
	if(element.has_child_nodes())
	{
		CL_DomNode collisions = element.get_first_child();
		if(collisions.get_node_name() == "collisions")
		{
			CL_DomNode coll = collisions.get_first_child();
			while(coll.is_element())
			{
				CL_DomElement elem = coll.to_element();
				if(coll.get_node_name() == "collision-box")
				{					
					TileCollisionBox collBox;
					collBox.x = elem.get_attribute_int("x");
					collBox.y = elem.get_attribute_int("y");
					collBox.width = elem.get_attribute_int("width");
					collBox.height = elem.get_attribute_int("height");

					_collision_boxes.push_back(collBox);
				}
				coll = coll.get_next_sibling();
			}
		}
	}
}

/************************************************************************/
/* Init physics                                                         */
/************************************************************************/
void Tile::create_physics(PhysicsEngine & physics_engine, 
						  std::vector<b2Body*> & physics_bodies,
						  float x, float y,
						  int tile_width, int tile_height, CL_Angle angle)
{
	
	for(unsigned int i=0; i<_collision_boxes.size(); ++i)
	{
		TileCollisionBox cb = _collision_boxes[i];

		float cosa = cos(-angle.to_radians());
		float sina = sin(-angle.to_radians());

		CL_Mat2f rot;
		rot[0] = cosa;
		rot[1] = -sina;
		rot[2] = sina;
		rot[3] = cosa;

		CL_Vec2f pos;
		pos.x =(float) (tile_width / 2 - cb.x);
		pos.y =(float) (tile_height / 2 - cb.y);

		pos = rot * pos;


		b2BodyDef colldef;
		colldef.position.Set(x + tile_width/20.0f - pos.x/10.0f,
			y - tile_height/20.0f + pos.y / 10.f);
		colldef.angle = angle.to_radians();
		b2Body * p_body = physics_engine.get_world()->CreateBody(&colldef);
		b2PolygonDef shapedef;
		shapedef.SetAsBox(cb.width /20.0f, cb.height/20.0f);
		p_body->CreateShape(&shapedef);
		physics_engine.add_box(Box(p_body, cb.width / 20.f, cb.height / 20.f, CL_Colorf::blue));
		physics_bodies.push_back(p_body);
	}	
}