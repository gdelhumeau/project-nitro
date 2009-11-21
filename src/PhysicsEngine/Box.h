#ifndef _BOX_H_
#define _BOX_H_

#include <Box2D.h>

class Box{

public:
	Box(b2Body * p_body, float width, float height, CL_Colorf color)
	{
		_p_body = p_body;
		_width = width;
		_height = height;
		_color = color;
	}

	void draw(Screen & screen, float scroll_x, float scroll_y)
	{
		b2Vec2 pos1 = _p_body->GetWorldPoint(b2Vec2((float)-_width, (float)-_height));
		b2Vec2 pos2 = _p_body->GetWorldPoint(b2Vec2((float)-_width, (float)_height));
		b2Vec2 pos3 = _p_body->GetWorldPoint(b2Vec2((float)_width, (float)_height));
		b2Vec2 pos4 = _p_body->GetWorldPoint(b2Vec2((float)_width, (float)-_height));

		CL_Draw::line(screen.get_gc(),
			(float)(pos1.x * 10 -scroll_x),(float)(-pos1.y * 10 - scroll_y),
			(float)(pos2.x * 10 - scroll_x), (float)(-pos2.y * 10 - scroll_y),
			_color);
		CL_Draw::line(screen.get_gc(), 
			(float)(pos3.x * 10 -scroll_x) , (float)(-pos3.y * 10 - scroll_y),
			(float)(pos2.x * 10 - scroll_x), (float)(-pos2.y * 10 - scroll_y),
			_color);
		CL_Draw::line(screen.get_gc(),
			(float)(pos3.x * 10 - scroll_x), (float)(-pos3.y * 10 - scroll_y),
			(float)(pos4.x * 10 - scroll_x), (float)(-pos4.y * 10 - scroll_y),
			_color);
		CL_Draw::line(screen.get_gc(),
			(float)(pos1.x * 10 - scroll_x), (float)(-pos1.y * 10 - scroll_y),
			(float)(pos4.x * 10 - scroll_x), (float)(-pos4.y * 10 - scroll_y),
			_color);	
	}

	inline b2Body * get_body(){ return _p_body; }

private:

	float _width;

	float _height;

	b2Body * _p_body;

	CL_Colorf _color;

};

#endif