// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : TireTrack.h
//  Description : 
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#ifndef _TIRE_TRACK_H_
#define _TIRE_TRACK_H_

#include <vector>
#include <Box2D.h>
#include "Screen.h"
#include "Tools.h"

/** 
* A single tire track (just a point) 
*/
class TireTrack{

public:

	/** Constructor */
	TireTrack(b2Vec2 pos, float m)
	{
		_pos = pos;
		_m = m;
	}

	/** Return pos */
	inline b2Vec2 get_pos() const { return _pos; }

	/** Return magnitude */
	inline float get_m() const { return _m; }

	/** Update magnitude */
	inline void update(float dt){ _m = max(0, _m - dt * 0.05f); }

private:

	/** Point location */
	b2Vec2 _pos;
	
	/** Magnitude (in [0;1]) */
	float _m;

};

/** 
* The tire track manager can draw tracks 
*/
class TireTrackManager{

public:

	/** Constructor */
	TireTrackManager();

	/** Init */
	void init(Screen & screen);

	/** Add a tire track to the manager */
	void add(TireTrack t);

	/** Draw all tire tracks */
	void draw(Screen & screen, float scroll_x, float scroll_y, b2Vec2 car_pos);

	/** Remove old traces */
	void update(b2Vec2 car_pos, float delta_time);

	/** Mutex */
	inline CL_Mutex & get_mutex(){ return _mutex; }

private:

	/** TireTrack units */ 
	std::vector<TireTrack> _tire_tracks;

	CL_Sprite _trace;

	/** Mutex */
	CL_Mutex _mutex;

};

#endif
